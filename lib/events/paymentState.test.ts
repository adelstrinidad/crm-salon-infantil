import { describe, it, expect } from "vitest";
import { resolvePaidState, resolveStateAfterReversal, resolveStateAfterPriceChange } from "./paymentState";

// Auto state-advance when a payment is recorded. Amounts in cents.
describe("resolvePaidState", () => {
  it("advances to PAGADO when fully paid", () => {
    expect(resolvePaidState("RESERVADO", 100_00, 100_00)).toBe("PAGADO");
  });

  it("advances to PAGADO when overpaid", () => {
    expect(resolvePaidState("RESERVADO", 150_00, 100_00)).toBe("PAGADO");
  });

  it("advances to PAGADO from PRESUPUESTADO and SENADO too", () => {
    expect(resolvePaidState("PRESUPUESTADO", 100_00, 100_00)).toBe("PAGADO");
    expect(resolvePaidState("SENADO", 100_00, 100_00)).toBe("PAGADO");
  });

  it("advances a quote/reservation to SENADO on a partial payment", () => {
    expect(resolvePaidState("PRESUPUESTADO", 40_00, 100_00)).toBe("SENADO");
    expect(resolvePaidState("RESERVADO", 40_00, 100_00)).toBe("SENADO");
  });

  it("does not change SENADO on a further partial payment (still owes)", () => {
    expect(resolvePaidState("SENADO", 60_00, 100_00)).toBeNull();
  });

  it("returns null when nothing has been collected", () => {
    expect(resolvePaidState("RESERVADO", 0, 100_00)).toBeNull();
  });

  it("returns null when already PAGADO", () => {
    expect(resolvePaidState("PAGADO", 100_00, 100_00)).toBeNull();
  });

  it("never auto-changes CERRADO, SUSPENDIDO or EN_CURSO", () => {
    expect(resolvePaidState("CERRADO", 100_00, 100_00)).toBeNull();
    expect(resolvePaidState("SUSPENDIDO", 100_00, 100_00)).toBeNull();
    // While running, the badge must keep saying "En curso" — staff closes it
    // manually after the party regardless of payments.
    expect(resolvePaidState("EN_CURSO", 100_00, 100_00)).toBeNull();
    expect(resolvePaidState("EN_CURSO", 40_00, 100_00)).toBeNull();
  });

  it("returns null when the event has no price", () => {
    expect(resolvePaidState("RESERVADO", 0, 0)).toBeNull();
  });
});

describe("resolveStateAfterReversal", () => {
  it("steps a paid event back to match what is still collected", () => {
    expect(resolveStateAfterReversal("PAGADO", 40_00, 100_00)).toBe("SENADO");
    expect(resolveStateAfterReversal("PAGADO", 0, 100_00)).toBe("RESERVADO");
    expect(resolveStateAfterReversal("SENADO", 0, 100_00)).toBe("RESERVADO");
  });

  it("no change when what remains still covers the state", () => {
    expect(resolveStateAfterReversal("PAGADO", 100_00, 100_00)).toBeNull();
    expect(resolveStateAfterReversal("SENADO", 10_00, 100_00)).toBeNull();
  });

  it("never touches states payments don't set", () => {
    for (const state of ["EN_CURSO", "CERRADO", "SUSPENDIDO", "RESERVADO", "PRESUPUESTADO"] as const) {
      expect(resolveStateAfterReversal(state, 0, 100_00)).toBeNull();
    }
  });
});

describe("resolveStateAfterPriceChange", () => {
  it("a paid event owes again when the price goes above what was collected", () => {
    expect(resolveStateAfterPriceChange("PAGADO", 1000, 1500)).toBe("SENADO");
    expect(resolveStateAfterPriceChange("PAGADO", 1000, 1001)).toBe("SENADO");
  });

  it("a deposit that now covers the price makes it paid", () => {
    expect(resolveStateAfterPriceChange("SENADO", 1000, 1000)).toBe("PAGADO");
    expect(resolveStateAfterPriceChange("SENADO", 1000, 800)).toBe("PAGADO");
  });

  it("no change while the state still matches", () => {
    expect(resolveStateAfterPriceChange("PAGADO", 1000, 1000)).toBeNull();
    expect(resolveStateAfterPriceChange("SENADO", 1000, 1001)).toBeNull();
  });

  it("keeps a state chosen by hand when nothing was collected", () => {
    expect(resolveStateAfterPriceChange("PAGADO", 0, 1500)).toBeNull();
    expect(resolveStateAfterPriceChange("RESERVADO", 0, 1500)).toBeNull();
  });

  it("never touches running, closed or suspended events", () => {
    for (const state of ["EN_CURSO", "CERRADO", "SUSPENDIDO"] as const) {
      expect(resolveStateAfterPriceChange(state, 1000, 1500)).toBeNull();
      expect(resolveStateAfterPriceChange(state, 1000, 500)).toBeNull();
    }
  });
});
