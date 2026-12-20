import { describe, it, expect } from "vitest";
import { insumoSchema, insumoQuickSchema } from "./schema";

describe("insumoSchema", () => {
  it("accepts a valid insumo and converts eventPrice pesos → cents", () => {
    const parsed = insumoSchema.parse({
      name: "Gaseosa 2L",
      unit: "unidad",
      stockQty: 12,
      minStock: 3,
      eventPrice: "1500.50",
      notes: "",
    });
    expect(parsed.stockQty).toBe(12);
    expect(parsed.minStock).toBe(3);
    expect(parsed.unit).toBe("unidad");
    expect(parsed.eventPrice).toBe(150050);
  });

  it("rejects a negative eventPrice", () => {
    const r = insumoSchema.safeParse({
      name: "X",
      unit: "kg",
      stockQty: 0,
      minStock: 0,
      eventPrice: "-1",
    });
    expect(r.success).toBe(false);
  });

  it("defaults an empty eventPrice to 0 cents", () => {
    const parsed = insumoSchema.parse({
      name: "X",
      unit: "kg",
      stockQty: 0,
      minStock: 0,
      eventPrice: "",
    });
    expect(parsed.eventPrice).toBe(0);
  });

  it("rejects non-numeric stock (string)", () => {
    const r = insumoSchema.safeParse({ name: "X", unit: "kg", stockQty: "12", minStock: 0, eventPrice: "0" });
    expect(r.success).toBe(false);
  });

  it("rejects an empty name", () => {
    const r = insumoSchema.safeParse({ name: "", unit: "kg", stockQty: 0, minStock: 0, eventPrice: "0" });
    expect(r.success).toBe(false);
  });

  it("rejects an unknown unit", () => {
    const r = insumoSchema.safeParse({ name: "X", unit: "barril", stockQty: 0, minStock: 0, eventPrice: "0" });
    expect(r.success).toBe(false);
  });

  it("rejects negative or non-integer stock", () => {
    expect(insumoSchema.safeParse({ name: "X", unit: "kg", stockQty: -1, minStock: 0, eventPrice: "0" }).success).toBe(false);
    expect(insumoSchema.safeParse({ name: "X", unit: "kg", stockQty: 1.5, minStock: 0, eventPrice: "0" }).success).toBe(false);
  });
});

describe("insumoQuickSchema (Nuevo insumo from a purchase)", () => {
  it("always starts the insumo at stock 0, whatever the input carries", () => {
    const parsed = insumoQuickSchema.parse({
      name: "Servilletas",
      unit: "caja",
      minStock: 2,
      eventPrice: "250",
      stockQty: 40, // stray field — the purchase brings the stock, not this
    });
    expect(parsed.stockQty).toBe(0);
    expect(parsed.minStock).toBe(2);
    expect(parsed.eventPrice).toBe(25000);
  });

  it("still requires a name and a valid unit", () => {
    expect(insumoQuickSchema.safeParse({ name: "", unit: "kg", minStock: 0, eventPrice: "0" }).success).toBe(false);
    expect(insumoQuickSchema.safeParse({ name: "X", unit: "metro", minStock: 0, eventPrice: "0" }).success).toBe(false);
  });
});
