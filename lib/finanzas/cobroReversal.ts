// "Anular cobro": undo an INGRESO the venue received for an event — a cobro of
// the event price or the payment of a consumos bill — without erasing it.
// Same shape as "Anular pago" (postReversal): the original stays, flagged
// reversedAt, and a compensating EGRESO of the same amount nets the account.
//
// - Cobro del evento: the event's state steps back to match what is still
//   collected (PAGADO → SENADO → RESERVADO); running or closed events keep theirs.
// - Cobro de consumos: the lines it settled go back to pending, so the bill can
//   be charged again.
import { prisma } from "@/lib/prisma";
import { postReversal, type ReversalInput, type SettleResult } from "@/lib/pagos/pagosService";
import { resolveStateAfterReversal } from "@/lib/events/paymentState";
import type { AuditActors } from "@/lib/audit/actors";

export type CobroKind = "cobro" | "consumo";

// Which kind of cobro a movement is, or why it can't be annulled.
export function cobroKindOf(m: {
  type: string;
  kind: string | null;
  eventId: string | null;
  reversedAt: Date | null;
}): { ok: true; kind: CobroKind } | { ok: false; error: string } {
  if (m.type !== "INGRESO" || !m.eventId) return { ok: false, error: "No es un cobro de un evento" };
  if (m.reversedAt) return { ok: false, error: "Este cobro ya fue anulado" };
  if (m.kind == null) return { ok: true, kind: "cobro" };
  if (m.kind === "consumo") return { ok: true, kind: "consumo" };
  return { ok: false, error: "No es un cobro de un evento" };
}

export async function reverseCobro(
  movementId: string,
  reversal: ReversalInput,
  actors: AuditActors
): Promise<SettleResult> {
  const movement = await prisma.movement.findUnique({
    where: { id: movementId },
    include: { event: true, consumoLines: true },
  });
  if (!movement) return { ok: false, error: "Cobro no encontrado" };
  const check = cobroKindOf(movement);
  if (!check.ok) return check;
  const event = movement.event!;

  if (check.kind === "consumo") {
    if (movement.consumoLines.length === 0) {
      return { ok: false, error: "No se encuentran los consumos que pagó este cobro" };
    }
    const payer = movement.consumoLines[0].payerLabel ?? event.clientName;
    await postReversal({
      kind: "consumo",
      movement,
      compensatingType: "EGRESO",
      compensatingEventId: event.id,
      entityName: payer,
      eventId: event.id,
      eventName: event.name,
      description: `Anulación de cobro de consumos — ${event.name}`,
      originalPaidAt: movement.date,
      reversal,
      actors,
      clearLine: (tx) =>
        tx.eventConsumo.updateMany({
          where: { paidMovementId: movement.id },
          data: { paid: false, paidAt: null, paidMovementId: null },
        }),
    });
    return { ok: true, eventId: event.id };
  }

  // What stays collected once this cobro is gone decides the event's state.
  const others = await prisma.movement.aggregate({
    where: { eventId: event.id, type: "INGRESO", kind: null, reversedAt: null, id: { not: movement.id } },
    _sum: { amount: true },
  });
  const newState = resolveStateAfterReversal(event.state, others._sum.amount ?? 0, event.totalPrice);

  await postReversal({
    kind: "cobro",
    movement,
    compensatingType: "EGRESO",
    compensatingEventId: event.id,
    entityName: event.clientName,
    eventId: event.id,
    eventName: event.name,
    description: `Anulación de cobro — ${event.name}`,
    originalPaidAt: movement.date,
    reversal,
    actors,
    clearLine: (tx) =>
      newState ? tx.event.update({ where: { id: event.id }, data: { state: newState } }) : Promise.resolve(),
  });
  return { ok: true, eventId: event.id };
}
