// Manage EventStaff join records: assign internal hourly staff to an event,
// log estimated vs real working time, and track per-assignment payment.
import { prisma } from "@/lib/prisma";
import { assertUnpaid } from "./paidLine";
import { staffLineCost, effectiveMinutes } from "@/lib/staff/hours";
import type { AuditPerson } from "@/lib/audit/actors";

// Assign a staff member to an event with an estimated number of minutes.
// Upsert so re-adding updates the estimate instead of erroring on the unique
// (eventId, staffId) pair. `actualMinutes` is left untouched on update, and so is
// the hourly rate, saved from the catalog at assignment.
export async function addStaffToEvent(
  eventId: string,
  staffId: string,
  estMinutes: number | null = null,
) {
  const { hourlyRate } = await prisma.staff.findUniqueOrThrow({ where: { id: staffId } });
  return prisma.eventStaff.upsert({
    where: { eventId_staffId: { eventId, staffId } },
    create: { eventId, staffId, estMinutes, hourlyRate },
    update: { estMinutes },
  });
}

// Remove a staff assignment from an event. Snapshots the line (owed =
// staffLineCost over the effective minutes) into RemovedEventLine and deletes
// the live row in one transaction.
// `actor` is who removed the line (recorded in the audit snapshot).
export async function removeStaffFromEvent(eventId: string, staffId: string, actor: AuditPerson) {
  const row = await prisma.eventStaff.findUnique({
    where: { eventId_staffId: { eventId, staffId } },
    include: { staff: true, event: { select: { name: true } } },
  });
  if (!row) return null;
  assertUnpaid(row);
  const amount = staffLineCost(
    row.hourlyRate,
    effectiveMinutes(row.estMinutes, row.actualMinutes),
  );
  const [, deleted] = await prisma.$transaction([
    prisma.removedEventLine.create({
      data: {
        kind: "staff",
        eventId,
        eventName: row.event.name,
        entityName: row.staff.name,
        entityRole: row.staff.role,
        amount,
        paid: row.paid,
        paidAt: row.paidAt,
        originalCreatedAt: row.createdAt,
        actorUserId: actor.id,
        actorName: actor.name,
      },
    }),
    prisma.eventStaff.delete({
      where: { eventId_staffId: { eventId, staffId }, paid: false },
    }),
  ]);
  return deleted;
}

// Log the real hours worked after the event. Setting this resolves the
// "falta registro de empleados" flag for the assignment.
export async function setStaffActualMinutes(
  eventId: string,
  staffId: string,
  actualMinutes: number | null,
) {
  // A paid line's cost is settled: changing its hours would make the payment
  // and the cost disagree. Annul the payment first to correct them.
  const { count } = await prisma.eventStaff.updateMany({
    where: { eventId, staffId, paid: false },
    data: { actualMinutes },
  });
  if (count === 0) throw new Error("Las horas de un pago ya registrado no se pueden cambiar");
}

export async function setStaffPaid(eventId: string, staffId: string, paid: boolean) {
  return prisma.eventStaff.update({
    where: { eventId_staffId: { eventId, staffId } },
    data: { paid, paidAt: paid ? new Date() : null },
  });
}
