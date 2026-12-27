// Manage EventService join records and compute financial summary.
import { prisma } from "@/lib/prisma";
import { assertUnpaid } from "./paidLine";
import type { AuditPerson } from "@/lib/audit/actors";

export async function getEventWithServices(id: string) {
  return prisma.event.findUniqueOrThrow({
    where: { id },
    include: {
      services: {
        include: { service: true },
        orderBy: { service: { name: "asc" } },
      },
    },
  });
}

// Add a service, saving the catalog's current cost and price on the line.
// Re-adding one that is already there only changes the quantity.
export async function addServiceToEvent(eventId: string, serviceId: string, qty = 1) {
  const where = { eventId_serviceId: { eventId, serviceId } };
  return prisma.$transaction(async (tx) => {
    const existing = await tx.eventService.findUnique({ where });
    assertUnpaid(existing);
    if (existing) return tx.eventService.update({ where, data: { qty } });
    const { cost, price } = await tx.service.findUniqueOrThrow({ where: { id: serviceId } });
    // A service has one price per event: what is waived is what is charged.
    await tx.eventBonificado.updateMany({ where: { eventId, serviceId }, data: { price } });
    return tx.eventService.create({ data: { eventId, serviceId, qty, cost, price } });
  });
}

// Remove a service from an event. Snapshots the line (owed = cost × qty)
// into RemovedEventLine and deletes the live row in one transaction.
// `actor` is who removed the line (recorded in the audit snapshot).
export async function removeServiceFromEvent(eventId: string, serviceId: string, actor: AuditPerson) {
  const row = await prisma.eventService.findUnique({
    where: { eventId_serviceId: { eventId, serviceId } },
    include: { service: true, event: { select: { name: true } } },
  });
  if (!row) return null;
  assertUnpaid(row);
  const [, deleted] = await prisma.$transaction([
    prisma.removedEventLine.create({
      data: {
        kind: "service",
        eventId,
        eventName: row.event.name,
        entityName: row.service.name,
        entityRole: null,
        amount: row.cost * row.qty,
        paid: row.paid,
        paidAt: row.paidAt,
        originalCreatedAt: row.createdAt,
        actorUserId: actor.id,
        actorName: actor.name,
      },
    }),
    prisma.eventService.delete({
      where: { eventId_serviceId: { eventId, serviceId }, paid: false },
    }),
  ]);
  return deleted;
}
