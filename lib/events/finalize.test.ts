import { describe, it, expect } from "vitest";
import { canFinalize, finalizePendingItems } from "./finalize";
import { formatMoney } from "@/lib/money";

describe("canFinalize", () => {
  it("only a running event can be finalized", () => {
    expect(canFinalize("EN_CURSO")).toBe(true);
    for (const s of ["PRESUPUESTADO", "RESERVADO", "SENADO", "PAGADO", "CERRADO", "SUSPENDIDO"] as const) {
      expect(canFinalize(s)).toBe(false);
    }
  });
});

describe("finalizePendingItems", () => {
  const base = { staffWithoutHours: 0, consumosOpen: false, saldo: 0, formatMoney };

  it("is empty when nothing is pending", () => {
    expect(finalizePendingItems(base)).toEqual([]);
  });

  it("lists missing hours, open consumos and the unpaid balance", () => {
    expect(
      finalizePendingItems({ ...base, staffWithoutHours: 2, consumosOpen: true, saldo: 1500000 }),
    ).toEqual([
      "2 empleados sin horas reales registradas",
      "Los consumos siguen abiertos",
      "Saldo pendiente de cobro: $15.000",
    ]);
  });

  it("uses the singular for one employee", () => {
    expect(finalizePendingItems({ ...base, staffWithoutHours: 1 })).toEqual([
      "1 empleado sin horas reales registradas",
    ]);
  });

  it("leaves the balance out when the viewer may not see prices", () => {
    expect(finalizePendingItems({ ...base, saldo: null })).toEqual([]);
  });
});
