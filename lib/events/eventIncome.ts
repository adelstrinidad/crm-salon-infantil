// What an event has brought in, split the way the venue reads it. Pure, so the
// detail page, the presupuesto and tests share one definition.
//
// - Cobrado del evento: INGRESO movements against the event price. Only these
//   reduce the saldo — totalPrice covers the services package.
// - Consumos cobrados: payments of the consumption bill (kind "consumo"). Real
//   income, but outside the price, so they never touch the saldo.
// An annulled cobro (reversedAt set) counts as neither; the compensating
// movement it got (kind "reversal") isn't a cobro either.
type IncomeMovement = { type: string; kind: string | null; amount: number; reversedAt?: Date | null };

const isLive = (m: IncomeMovement) => m.type === "INGRESO" && m.reversedAt == null;

export function isConsumoCobro(m: IncomeMovement): boolean {
  return isLive(m) && m.kind === "consumo";
}

export function isEventCobro(m: IncomeMovement): boolean {
  return isLive(m) && m.kind == null;
}

export type EventIncome = {
  cobrado: number;
  consumosCobrados: number;
  totalIngresado: number;
  saldo: number;
  // Running "cobrado del evento" per movement, in order; null for rows that
  // don't count against the price.
  acumulados: (number | null)[];
};

export function summarizeEventIncome(movements: readonly IncomeMovement[], totalPrice: number): EventIncome {
  let cobrado = 0;
  let consumosCobrados = 0;
  const acumulados: (number | null)[] = [];
  for (const m of movements) {
    if (isEventCobro(m)) {
      cobrado += m.amount;
      acumulados.push(cobrado);
    } else {
      if (isConsumoCobro(m)) consumosCobrados += m.amount;
      acumulados.push(null);
    }
  }
  return {
    cobrado,
    consumosCobrados,
    totalIngresado: cobrado + consumosCobrados,
    saldo: totalPrice - cobrado,
    acumulados,
  };
}
