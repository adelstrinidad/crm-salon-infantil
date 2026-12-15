import { describe, it, expect } from "vitest";
import { summarizeEventIncome, isConsumoCobro, isEventCobro } from "./eventIncome";

const cobro = (amount: number) => ({ type: "INGRESO", kind: null, amount });
const consumo = (amount: number) => ({ type: "INGRESO", kind: "consumo", amount });
const egreso = (amount: number) => ({ type: "EGRESO", kind: null, amount });

describe("summarizeEventIncome", () => {
  it("keeps consumo payments out of the saldo but in the total brought in", () => {
    // The reported case: a cobro before the event, then the consumos bill.
    const income = summarizeEventIncome([cobro(200_000_00), consumo(20_000_00)], 418_000_00);

    expect(income).toMatchObject({
      cobrado: 200_000_00,
      consumosCobrados: 20_000_00,
      totalIngresado: 220_000_00,
      saldo: 218_000_00,
    });
  });

  it("runs the acumulado over event cobros only", () => {
    const income = summarizeEventIncome(
      [cobro(100_00), consumo(50_00), egreso(30_00), cobro(200_00)],
      1_000_00,
    );
    expect(income.acumulados).toEqual([100_00, null, null, 300_00]);
  });

  it("ignores egresos in every total", () => {
    const income = summarizeEventIncome([egreso(500_00)], 1_000_00);
    expect(income).toMatchObject({ cobrado: 0, consumosCobrados: 0, totalIngresado: 0, saldo: 1_000_00 });
  });

  it("an event with no movements owes its whole price", () => {
    expect(summarizeEventIncome([], 1_000_00).saldo).toBe(1_000_00);
  });
});

describe("summarizeEventIncome — annulled cobros", () => {
  it("skips an annulled cobro and its compensating EGRESO", () => {
    const annulled = { ...cobro(60_00), reversedAt: new Date() };
    const compensating = { type: "EGRESO", kind: "reversal", amount: 60_00 };
    const income = summarizeEventIncome([cobro(40_00), annulled, compensating], 100_00);
    expect(income).toMatchObject({ cobrado: 40_00, saldo: 60_00 });
    expect(income.acumulados).toEqual([40_00, null, null]);
  });

  it("skips an annulled consumos payment", () => {
    const annulled = { ...consumo(20_00), reversedAt: new Date() };
    expect(summarizeEventIncome([annulled], 0)).toMatchObject({ consumosCobrados: 0, totalIngresado: 0 });
  });
});

describe("isConsumoCobro / isEventCobro", () => {
  it("classifies an INGRESO by kind, and never an EGRESO", () => {
    expect(isConsumoCobro(consumo(1))).toBe(true);
    expect(isEventCobro(consumo(1))).toBe(false);
    expect(isEventCobro(cobro(1))).toBe(true);
    expect(isEventCobro(egreso(1))).toBe(false);
    expect(isConsumoCobro({ type: "EGRESO", kind: "consumo", amount: 1 })).toBe(false);
  });
});
