// Decide whether recording a payment should auto-advance an event's state.
// Pure function — given the current state, the total collected (cobrado) and
// the event price (both in cents), return the new state, or null for no change.
//
// Rules:
//   - Fully paid (cobrado >= totalPrice, totalPrice > 0) → PAGADO.
//   - Partially paid (0 < cobrado < totalPrice) → SENADO (deposit / "seña").
//   - Never downgrade: CERRADO, SUSPENDIDO and already-PAGADO events are left
//     untouched, and a partial payment never moves SENADO back or past itself.
import type { EventState } from "./schema";

export function resolvePaidState(
  current: EventState,
  cobrado: number,
  totalPrice: number
): EventState | null {
  if (totalPrice <= 0) return null;

  // Terminal / manual states are never auto-changed. EN_CURSO is also manual:
  // while the event is running the badge must keep saying "En curso" — staff
  // closes it explicitly once the party ends, regardless of payments.
  if (current === "CERRADO" || current === "SUSPENDIDO" || current === "EN_CURSO") return null;

  const fullyPaid = cobrado >= totalPrice;

  if (fullyPaid) {
    return current === "PAGADO" ? null : "PAGADO";
  }

  // Partial payment: promote a quote/reservation to "deposit paid".
  if (cobrado > 0 && (current === "PRESUPUESTADO" || current === "RESERVADO")) {
    return "SENADO";
  }

  return null;
}

// After a cobro is annulled the event may owe again: step a paid state back to
// match what is still collected. Only the states payments themselves set
// (SENADO, PAGADO) are touched; running, closed, suspended, quoted and
// reserved events keep theirs. Returns the new state, or null for no change.
export function resolveStateAfterReversal(
  current: EventState,
  cobrado: number,
  totalPrice: number
): EventState | null {
  if (current !== "SENADO" && current !== "PAGADO") return null;
  const target: EventState =
    totalPrice > 0 && cobrado >= totalPrice ? "PAGADO" : cobrado > 0 ? "SENADO" : "RESERVADO";
  return target === current ? null : target;
}

// After the event's price changes: the state payments set must match what was
// collected against the new price. With nothing collected the state was chosen
// by hand and stays. Returns the new state, or null for no change.
export function resolveStateAfterPriceChange(
  current: EventState,
  cobrado: number,
  totalPrice: number
): EventState | null {
  if (cobrado <= 0) return null;
  if (current === "PAGADO" && cobrado < totalPrice) return "SENADO";
  return resolvePaidState(current, cobrado, totalPrice);
}
