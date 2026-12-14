// What an event has brought in, split the way the venue reads it. Pure, so the
// detail page, the presupuesto and tests share one definition.
//
// - Cobrado del evento: INGRESO movements against the event price. Only these
//   reduce the saldo — totalPrice covers the services package.
// - Consumos cobrados: payments of the consumption bill (kind "consumo"). Real
//   income, but outside the price, so they never touch the saldo.
type IncomeMovement = { type: string; kind: string | null; amount: number };

export function isConsumoCobro(m: IncomeMovement): boolean {
  return m.type === "INGRESO" && m.kind === "consumo";
}

export function isEventCobro(m: IncomeMovement): boolean {
  return m.type === "INGRESO" && m.kind !== "consumo";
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
