import { describe, it, expect } from "vitest";
import { eventPaymentStatus, paymentBadgeFor, hasSaldoPendiente } from "./paymentStatus";

describe("eventPaymentStatus", () => {
  it("is Pagado once the price is collected (or overpaid)", () => {
    expect(eventPaymentStatus(100000, 100000)).toEqual({ kind: "pagado" });
    expect(eventPaymentStatus(100000, 120000)).toEqual({ kind: "pagado" });
  });

  it("reports the unpaid balance", () => {
    expect(eventPaymentStatus(100000, 30000)).toEqual({ kind: "saldo", saldo: 70000 });
    expect(eventPaymentStatus(100000, 0)).toEqual({ kind: "saldo", saldo: 100000 });
  });

  it("has nothing to say for an event without price", () => {
    expect(eventPaymentStatus(0, 0)).toBeNull();
  });
});

describe("paymentBadgeFor", () => {
  it("shows for running and closed events, whose state hides the payment", () => {
    expect(paymentBadgeFor("CERRADO", 100000, 100000)).toEqual({ kind: "pagado" });
    expect(paymentBadgeFor("EN_CURSO", 100000, 40000)).toEqual({ kind: "saldo", saldo: 60000 });
  });

  it("stays hidden where the state already tells it", () => {
    for (const s of ["PRESUPUESTADO", "RESERVADO", "SENADO", "PAGADO", "SUSPENDIDO"] as const) {
      expect(paymentBadgeFor(s, 100000, 40000)).toBeNull();
    }
  });
});

describe("hasSaldoPendiente", () => {
  it("is true for a confirmed, running or closed event that still owes", () => {
    for (const s of ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO", "CERRADO"] as const) {
      expect(hasSaldoPendiente(s, 100000, 40000)).toBe(true);
    }
  });

  it("ignores quotes, suspended events, paid ones and events without price", () => {
    expect(hasSaldoPendiente("PRESUPUESTADO", 100000, 0)).toBe(false);
    expect(hasSaldoPendiente("SUSPENDIDO", 100000, 0)).toBe(false);
    expect(hasSaldoPendiente("CERRADO", 100000, 100000)).toBe(false);
    expect(hasSaldoPendiente("CERRADO", 0, 0)).toBe(false);
  });
});
