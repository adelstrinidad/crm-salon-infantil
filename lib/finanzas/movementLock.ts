// Which movements the Movimientos screen may edit or delete. Pure.
//
// A movement written by a flow — a cobro or a pago of an event, a consumos
// payment, a purchase payment, an annulment — mirrors a record elsewhere
// (paid lines, the event's state). Editing it here would leave that record
// out of sync, so those are corrected only by annulling them where they come
// from ("Anular cobro" / "Anular pago"). Manual movements and transfers stay
// editable.
export type LockableMovement = {
  eventId: string | null;
  kind: string | null;
  reversedAt: Date | null;
  providerPayment?: unknown;
  servicePayment?: unknown;
  staffPayment?: unknown;
  compraPayment?: unknown;
};

export type MovementLock = { locked: false } | { locked: true; reason: string };

export function movementLock(m: LockableMovement): MovementLock {
  if (m.reversedAt) return { locked: true, reason: "Anulado" };
  if (m.kind === "reversal") return { locked: true, reason: "Anulación" };
  if (m.compraPayment) return { locked: true, reason: "Pago de una compra" };
  if (m.providerPayment || m.servicePayment || m.staffPayment) {
    return { locked: true, reason: "Pago de un evento" };
  }
  if (m.kind === "consumo") return { locked: true, reason: "Cobro de consumos" };
  if (m.eventId) return { locked: true, reason: "Cobro de un evento" };
  return { locked: false };
}

// The include that loads everything movementLock() looks at.
export const MOVEMENT_LOCK_INCLUDE = {
  providerPayment: { select: { id: true } },
  servicePayment: { select: { id: true } },
  staffPayment: { select: { id: true } },
  compraPayment: { select: { id: true } },
} as const;

export const LOCKED_MOVEMENT_ERROR =
  "Este movimiento lo generó un cobro o un pago: no se edita ni se borra acá. Anulalo desde su origen.";
