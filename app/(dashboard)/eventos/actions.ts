"use server";
// Server Actions are the trust boundary: always validate here, even if the form already validated.
// The action receives raw form input (strings) and parses it through eventSchema (strings → Dates).

import { revalidatePath } from "next/cache";
import { eventSchema, cancelReasonSchema, lineQtySchema } from "@/lib/events/schema";
import type { EventFormInput } from "@/lib/events/schema";
import {
  createEvent,
  updateEvent,
  deleteEvent,
  EventNotCleanError,
  cancelEvent,
  CancelRequiresApprovalError,
  EventNotCancellableError,
  rescheduleEvent,
  findBlockingOverlap,
  isBlockingState,
  recomputeEventTotalPrice,
} from "@/lib/events/eventService";
import { addServiceToEvent } from "@/lib/events/eventServiceLines";
import { addProviderToEvent } from "@/lib/events/eventProviderLines";
import { addStaffToEvent } from "@/lib/events/eventStaffLines";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type EventLines = {
  services: { serviceId: string; qty: number }[];
  providerIds: string[];
  staff?: { staffId: string; estMinutes: number }[];
};
type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

// Hard double-booking guard: a confirmed booking cannot overlap another.
// Returns an error string when blocked, or null when the slot is free.
// Quotes (Presupuestado) and suspended events are exempt (see BLOCKING_STATES).
async function doubleBookingError(
  state: EventFormInput["state"],
  startAt: Date,
  endAt: Date,
  excludeId?: string,
): Promise<string | null> {
  if (!isBlockingState(state)) return null;
  const conflict = await findBlockingOverlap(startAt, endAt, excludeId);
  if (!conflict) return null;
  const when = new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(conflict.startAt);
  return `Doble reserva: el horario se superpone con "${conflict.name}" (${when}). Elegí otro horario o suspendé el evento existente.`;
}

export async function createEventAction(
  formInput: EventFormInput,
  lines?: EventLines
): Promise<ActionResult> {
  await requirePermission("evento.crear");
  const parsed = eventSchema.safeParse(formInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  const conflict = await doubleBookingError(parsed.data.state, parsed.data.startAt, parsed.data.endAt);
  if (conflict) return { ok: false, error: conflict };
  // A new event can't be born cancelled; createEvent refuses it too.
  if (parsed.data.state === "SUSPENDIDO") return { ok: false, error: new CancelRequiresApprovalError().message };
  for (const { qty } of lines?.services ?? []) {
    const line = lineQtySchema.safeParse(qty);
    if (!line.success) return { ok: false, error: line.error.issues[0].message };
  }
  const event = await createEvent(parsed.data);
  if (lines?.services?.length) {
    await Promise.all(lines.services.map((l) => addServiceToEvent(event.id, l.serviceId, l.qty)));
  }
  if (lines?.providerIds?.length) {
    await Promise.all(lines.providerIds.map((pid) => addProviderToEvent(event.id, pid)));
  }
  if (lines?.staff?.length) {
    await Promise.all(
      lines.staff.map((l) => addStaffToEvent(event.id, l.staffId, l.estMinutes || null)),
    );
  }
  // Price is derived from the service/bonificado lines, never entered by hand.
  await recomputeEventTotalPrice(event.id);
  revalidatePath("/eventos");
  return { ok: true, id: event.id };
}

export async function updateEventAction(
  id: string,
  formInput: EventFormInput
): Promise<ActionResult> {
  await requirePermission("evento.editar");
  const parsed = eventSchema.safeParse(formInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  const conflict = await doubleBookingError(parsed.data.state, parsed.data.startAt, parsed.data.endAt, id);
  if (conflict) return { ok: false, error: conflict };
  try {
    await updateEvent(id, parsed.data);
  } catch (e) {
    if (e instanceof CancelRequiresApprovalError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/eventos");
  return { ok: true };
}

// Reschedule from the calendar (drag-and-drop). Times arrive as epoch ms.
export async function rescheduleEventAction(
  id: string,
  startMs: number,
  endMs: number,
): Promise<ActionResult> {
  await requirePermission("evento.reprogramar");
  const startAt = new Date(startMs);
  const endAt = new Date(endMs);
  if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
    return { ok: false, error: "Rango de fechas inválido" };
  }
  await rescheduleEvent(id, startAt, endAt);
  revalidatePath("/calendario");
  revalidatePath("/eventos");
  return { ok: true };
}

export async function deleteEventAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("evento.eliminar", approval);
  if (!approved.ok) return approved;
  try {
    const deleted = await deleteEvent(id);
    await recordAudit({
      action: "evento.eliminar",
      entityType: "evento",
      entityId: id,
      entityLabel: deleted.name,
      actors: { actor: approved.user, approver: approved.approver },
    });
  } catch (e) {
    // Only a clean event is deletable; surface the reason in the confirm dialog.
    if (e instanceof EventNotCleanError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/eventos");
  return { ok: true };
}

// Cancel = move to SUSPENDIDO with a reason and a supervisor's own code. The
// event records who cancelled, who authorized and why (the event keeps its
// supervisor — approving does not take over the event).
export async function cancelEventAction(
  id: string,
  input: ApprovalInput & { reason: string }
): Promise<ActionResult> {
  const approved = await requireApprovedPermission("evento.cancelar", input);
  if (!approved.ok) return approved;
  const reason = cancelReasonSchema.safeParse(input.reason);
  if (!reason.success) return { ok: false, error: reason.error.issues[0].message };

  try {
    const cancelled = await cancelEvent(id, {
      reason: reason.data,
      cancelledById: approved.user.id,
      approvedById: approved.approver.id,
    });
    await recordAudit({
      action: "evento.cancelar",
      entityType: "evento",
      entityId: id,
      entityLabel: cancelled.name,
      detail: reason.data,
      actors: { actor: approved.user, approver: approved.approver },
    });
  } catch (e) {
    if (e instanceof EventNotCancellableError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/eventos");
  revalidatePath(`/eventos/${id}`);
  revalidatePath("/calendario");
  return { ok: true };
}
