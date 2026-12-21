// "Finalizar evento": a running event (EN_CURSO) is closed by hand once the
// party ends. Pure helpers so the page and tests share the same rules.
import type { EventState } from "./schema";

export const FINALIZABLE_STATE: EventState = "EN_CURSO";
export const FINALIZED_STATE: EventState = "CERRADO";

export function canFinalize(state: EventState): boolean {
  return state === FINALIZABLE_STATE;
}

// What is still open when the event is finalized. Finalizing is allowed anyway
// (the owner can finish these later); the confirm dialog lists them so nobody
// closes the event without noticing.
export function finalizePendingItems(input: {
  staffWithoutHours: number;
  consumosOpen: boolean;
  // Unpaid balance in cents; null when the viewer may not see prices.
  saldo: number | null;
  formatMoney: (cents: number) => string;
}): string[] {
  const items: string[] = [];
  if (input.staffWithoutHours > 0) {
    const n = input.staffWithoutHours;
    items.push(`${n} empleado${n !== 1 ? "s" : ""} sin horas reales registradas`);
  }
  if (input.consumosOpen) items.push("Los consumos siguen abiertos");
  if (input.saldo != null && input.saldo > 0) items.push(`Saldo pendiente de cobro: ${input.formatMoney(input.saldo)}`);
  return items;
}
