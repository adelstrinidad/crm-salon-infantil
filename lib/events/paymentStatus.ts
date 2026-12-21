// How much of the event price is collected, read apart from the event state.
// The state says where the event is in its life (En curso, Cerrado…); once it
// is running or closed it no longer says whether it was paid, so the UI shows
// this next to it. Pure: the detail page, the list, the calendar and the
// "Con saldo pendiente" filter share one definition.
import type { EventState } from "./schema";

export type EventPaymentStatus = { kind: "pagado" } | { kind: "saldo"; saldo: number };

// States that can still owe money. A quote isn't owed yet and a suspended
// event was cancelled.
export const OWING_STATES: readonly EventState[] = ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO", "CERRADO"];

// States whose badge hides the payment situation (Reservado/Señado/Pagado say
// it themselves).
const STATES_NEEDING_PAYMENT_BADGE: readonly EventState[] = ["EN_CURSO", "CERRADO"];

// cobrado = live event cobros (no consumos, no annulled) — see eventIncome.ts.
export function eventPaymentStatus(totalPrice: number, cobrado: number): EventPaymentStatus | null {
  if (totalPrice <= 0) return null; // nothing to collect (e.g. no services yet)
  const saldo = totalPrice - cobrado;
  return saldo <= 0 ? { kind: "pagado" } : { kind: "saldo", saldo };
}

export function paymentBadgeFor(
  state: EventState,
  totalPrice: number,
  cobrado: number,
): EventPaymentStatus | null {
  if (!STATES_NEEDING_PAYMENT_BADGE.includes(state)) return null;
  return eventPaymentStatus(totalPrice, cobrado);
}

export function hasSaldoPendiente(state: EventState, totalPrice: number, cobrado: number): boolean {
  return OWING_STATES.includes(state) && eventPaymentStatus(totalPrice, cobrado)?.kind === "saldo";
}
