import { describe, expect, it } from "vitest";
import { centsToPesos, formatMoney, parsePesosToCents } from "@/lib/money";
import { computeEventFinancials } from "@/lib/events/financials";
import { summarizeEventIncome } from "@/lib/events/eventIncome";
import { computeAccountBalance, summarizeGroupedByType, summarizeMovements } from "@/lib/finanzas/balance";
import {
  computeConsumosFinancials,
  computeConsumosSummary,
  pendingClientTotal,
  splitConsumosByPayer,
} from "@/lib/consumos/calc";
import { computeCompraTotal } from "@/lib/compras/calc";
import { staffLineCost } from "@/lib/staff/hours";

// The other unit tests check chosen examples. These run every calculation over
// many random inputs and compare with a second, deliberately naive calculation
// (exact integers, plain loops, signs written out by hand), so a mistake would
// have to be made twice to go unnoticed. The generator is seeded: a failure
// always reproduces.

const RUNS = 500;

function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    int,
    pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)],
    list: <T>(max: number, make: () => T): T[] => Array.from({ length: int(0, max) }, make),
  };
}

function check(name: string, run: (r: ReturnType<typeof randomFrom>) => void) {
  it(name, () => {
    for (let seed = 1; seed <= RUNS; seed++) run(randomFrom(seed));
  });
}

const MAX_CENTS = 5_000_000_00; // $5.000.000 per unit

describe("pesos ↔ cents", () => {
  it("reads every cent of a peso exactly, at small and large amounts", () => {
    for (const pesos of [0, 1, 19, 1005, 999_999, 90_000_000]) {
      for (let c = 0; c < 100; c++) {
        const typed = `${pesos}.${String(c).padStart(2, "0")}`;
        const cents = pesos * 100 + c;
        expect(parsePesosToCents(typed)).toBe(cents);
        expect(parsePesosToCents(`-${typed}`) + cents).toBe(0);
        // What an edit form shows, saved again untouched, is the same amount.
        expect(parsePesosToCents(String(centsToPesos(cents)))).toBe(cents);
      }
    }
  });

  check("the displayed amount says exactly the stored cents", (r) => {
    const cents = r.int(-MAX_CENTS, MAX_CENTS);
    const shown = formatMoney(cents).replace("$", "").replaceAll(".", "").replace(",", ".");
    expect(Math.round(Number(shown) * 100)).toBe(cents);
  });
});

describe("staff cost", () => {
  check("is rate × hours, to the nearest cent, never drifting", (r) => {
    const rate = r.int(0, MAX_CENTS);
    const halfHours = r.int(0, 48);
    // rate × halfHours / 2, rounded half up, in integers only.
    const exact = (BigInt(rate) * BigInt(halfHours) + BigInt(1)) / BigInt(2);
    expect(BigInt(staffLineCost(rate, halfHours * 30))).toBe(exact);
  });
});

describe("event financials", () => {
  check("match a line-by-line count and add up", (r) => {
    const service = () => ({ cost: r.int(0, MAX_CENTS), price: r.int(0, MAX_CENTS) });
    const services = r.list(6, () => ({ qty: r.int(1, 20), service: service() }));
    const bonificados = r.list(3, () => ({ qty: r.int(1, 5), service: service() }));
    const providers = r.list(5, () => ({ cost: r.int(0, MAX_CENTS) }));
    const staff = r.list(5, () => ({
      estMinutes: r.pick([null, 0, 60, 300]),
      actualMinutes: r.pick([null, 0, 30, 330]),
      staff: { hourlyRate: r.int(0, 1_000_000) },
    }));

    // One unit at a time, so nothing relies on a multiplication being right.
    let price = 0;
    let cost = 0;
    for (const l of services) for (let i = 0; i < l.qty; i++) { price += l.service.price; cost += l.service.cost; }
    let waived = 0;
    for (const l of bonificados) for (let i = 0; i < l.qty; i++) waived += l.service.price;
    let providerCost = 0;
    for (const l of providers) providerCost += l.cost;
    let staffCost = 0;
    for (const l of staff) {
      const minutes = l.actualMinutes !== null ? l.actualMinutes : l.estMinutes !== null ? l.estMinutes : 0;
      staffCost += Number((BigInt(l.staff.hourlyRate) * BigInt(minutes) + BigInt(30)) / BigInt(60));
    }

    expect(computeEventFinancials({ services, bonificados, providers, staff })).toEqual({
      servicePrice: price,
      serviceCost: cost,
      providerCost,
      staffCost,
      totalBonificado: waived,
      subtotal: price - waived,
      totalCost: cost + providerCost + staffCost,
      profit: price - waived - cost - providerCost - staffCost,
    });
  });
});

const TYPES = ["INGRESO", "EGRESO", "TRANSFERENCIA", "ARQUEO", "INVERSION", "RETIRO"] as const;

describe("accounts", () => {
  check("balances match a hand-kept book and transfers never create money", (r) => {
    const accounts = [0, 1, 2];
    const book = [0, 0, 0];
    let outsideMoney = 0;
    const movements = r.list(30, () => {
      const type = r.pick(TYPES);
      const from = r.pick(accounts);
      const to = (from + r.int(1, 2)) % 3;
      const amount = type === "ARQUEO" ? r.int(-10_000, 10_000) : r.int(1, MAX_CENTS);
      switch (type) {
        case "INGRESO":
        case "ARQUEO":
          book[from] += amount;
          outsideMoney += amount;
          break;
        case "TRANSFERENCIA":
          book[from] -= amount;
          book[to] += amount;
          break;
        default:
          book[from] -= amount;
          outsideMoney -= amount;
      }
      return { type, from, to, amount };
    });

    const balances = accounts.map((a) =>
      computeAccountBalance(
        movements.filter((m) => m.from === a),
        movements.filter((m) => m.type === "TRANSFERENCIA" && m.to === a),
      ),
    );
    expect(balances).toEqual(book);
    expect(balances[0] + balances[1] + balances[2]).toBe(outsideMoney);
  });

  check("ingreso/egreso totals agree row by row and grouped, and ignore annulled pairs", (r) => {
    const movements = r.list(25, () => ({
      type: r.pick(TYPES),
      amount: r.int(1, MAX_CENTS),
      kind: r.pick([null, "consumo", "reversal"]),
      reversedAt: r.pick([null, null, new Date(0)]),
    }));
    const live = movements.filter((m) => m.kind !== "reversal" && m.reversedAt === null);
    let ingreso = 0;
    let egreso = 0;
    for (const m of live) {
      if (m.type === "INGRESO") ingreso += m.amount;
      if (m.type === "EGRESO" || m.type === "INVERSION" || m.type === "RETIRO") egreso += m.amount;
    }
    expect(summarizeMovements(movements)).toEqual({ totalIngreso: ingreso, totalEgreso: egreso, net: ingreso - egreso });
    const grouped = TYPES.map((type) => ({
      type,
      sum: live.filter((m) => m.type === type).reduce((s, m) => s + m.amount, 0),
    }));
    expect(summarizeGroupedByType(grouped)).toEqual({ totalIngreso: ingreso, totalEgreso: egreso });
  });
});

describe("event income", () => {
  check("cobrado, saldo and the running total match a hand-kept count", (r) => {
    const price = r.int(0, MAX_CENTS);
    const movements = r.list(15, () => ({
      type: r.pick(["INGRESO", "EGRESO"]),
      kind: r.pick([null, "consumo", "reversal"]),
      amount: r.int(1, MAX_CENTS),
      reversedAt: r.pick([null, null, new Date(0)]),
    }));
    let cobrado = 0;
    let consumos = 0;
    const running = movements.map((m) => {
      if (m.type !== "INGRESO" || m.reversedAt !== null) return null;
      if (m.kind === "consumo") consumos += m.amount;
      if (m.kind !== null) return null;
      cobrado += m.amount;
      return cobrado;
    });
    expect(summarizeEventIncome(movements, price)).toEqual({
      cobrado,
      consumosCobrados: consumos,
      totalIngresado: cobrado + consumos,
      saldo: price - cobrado,
      acumulados: running,
    });
  });
});

describe("consumos bill", () => {
  check("every way of splitting the bill adds up to the same total", (r) => {
    const lines = r.list(20, () => {
      const guest = r.pick([null, "Tío Juan", "Abuela"]);
      return {
        tableNumber: r.int(1, 5),
        qty: r.int(1, 10),
        unitPrice: r.int(0, 100_000),
        payerType: guest ? "INVITADO" : "CLIENTE",
        payerLabel: guest,
        paid: r.pick([true, false]),
      };
    });
    let total = 0;
    let paid = 0;
    let clientPending = 0;
    for (const l of lines) {
      let line = 0;
      for (let i = 0; i < l.qty; i++) line += l.unitPrice;
      total += line;
      if (l.paid) paid += line;
      if (!l.paid && l.payerType === "CLIENTE") clientPending += line;
    }

    expect(computeConsumosFinancials(lines)).toEqual({ vendido: total, cobrado: paid, pendiente: total - paid });
    expect(pendingClientTotal(lines)).toBe(clientPending);
    const summary = computeConsumosSummary(lines);
    expect(summary.total).toBe(total);
    expect(summary.byTable.reduce((s, t) => s + t.total, 0)).toBe(total);
    expect(summary.byTable.reduce((s, t) => s + t.qty, 0)).toBe(summary.totalQty);
    const { invitados } = splitConsumosByPayer(lines);
    expect(clientPending + invitados.reduce((s, g) => s + g.pendingTotal, 0)).toBe(total - paid);
    for (const g of invitados) expect(g.paid).toBe(g.pendingTotal === 0);
  });
});

describe("purchase total", () => {
  check("matches buying one unit at a time", (r) => {
    const lines = r.list(10, () => ({ qty: r.int(1, 50), unitCost: r.int(1, MAX_CENTS) }));
    let total = 0;
    for (const l of lines) for (let i = 0; i < l.qty; i++) total += l.unitCost;
    expect(computeCompraTotal(lines)).toBe(total);
  });
});
