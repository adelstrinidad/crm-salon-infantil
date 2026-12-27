import { describe, it, expect } from "vitest";
import { compraSchema, compraFormInputSchema } from "./schema";

describe("compraSchema (transform)", () => {
  it("parses qty to int and unitCost pesos→cents, date to Date", () => {
    const r = compraSchema.safeParse({
      proveedorId: "p1",
      date: "2026-06-10",
      notes: "",
      lines: [{ insumoId: "i1", qty: "12", unitCost: "8" }],
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.lines[0]).toEqual({ insumoId: "i1", qty: 12, unitCost: 800 });
      expect(r.data.date).toBeInstanceOf(Date);
      expect(r.data.notes).toBeUndefined(); // empty string → undefined
    }
  });

  it("requires at least one line", () => {
    const r = compraSchema.safeParse({
      proveedorId: "p1",
      date: "2026-06-10",
      lines: [],
    });
    expect(r.success).toBe(false);
  });

  it("rejects a non-positive quantity", () => {
    const r = compraSchema.safeParse({
      proveedorId: "p1",
      date: "2026-06-10",
      lines: [{ insumoId: "i1", qty: "0", unitCost: "8" }],
    });
    expect(r.success).toBe(false);
  });

  it("rejects a non-positive unit cost", () => {
    const r = compraSchema.safeParse({
      proveedorId: "p1",
      date: "2026-06-10",
      lines: [{ insumoId: "i1", qty: "1", unitCost: "0" }],
    });
    expect(r.success).toBe(false);
  });

  it("requires a proveedor", () => {
    const r = compraSchema.safeParse({
      proveedorId: "",
      date: "2026-06-10",
      lines: [{ insumoId: "i1", qty: "1", unitCost: "8" }],
    });
    expect(r.success).toBe(false);
  });
});

// The form validates with the input schema: positivity must surface there, on
// the line's own field, so the message shows under it (not only server-side).
describe("compraFormInputSchema (line fields)", () => {
  const base = { proveedorId: "p1", date: "2026-06-10" };
  const issuesFor = (line: { insumoId: string; qty: string; unitCost: string }) => {
    const r = compraFormInputSchema.safeParse({ ...base, lines: [line] });
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  };

  it("flags a zero, negative or fractional quantity on the qty field", () => {
    for (const qty of ["0", "-2", "1.5", "abc"]) {
      expect(issuesFor({ insumoId: "i1", qty, unitCost: "8" })).toContain("lines.0.qty: Cantidad inválida");
    }
  });

  it("flags a zero, negative or malformed cost on the unitCost field", () => {
    for (const unitCost of ["0", "-1", "1.234", "12abc", "1e3"]) {
      expect(issuesFor({ insumoId: "i1", qty: "1", unitCost })).toContain("lines.0.unitCost: Costo inválido");
    }
  });

  it("accepts a whole positive quantity and a positive cost", () => {
    expect(issuesFor({ insumoId: "i1", qty: "3", unitCost: "0.5" })).toEqual([]);
  });
});

describe("compra 'Ya está pagada'", () => {
  const base = {
    proveedorId: "p1",
    date: "2026-06-10",
    lines: [{ insumoId: "i1", qty: "2", unitCost: "100" }],
  };

  it("requires the account when checked, on the paidAccountId field", () => {
    const r = compraFormInputSchema.safeParse({ ...base, alreadyPaid: true, paidAccountId: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["paidAccountId"]);
    expect(r.error?.issues[0].message).toBe("Elegí la cuenta del pago");
  });

  it("passes the account through only when checked", () => {
    const paid = compraSchema.parse({ ...base, alreadyPaid: true, paidAccountId: "acc1" });
    expect(paid.paidFromAccountId).toBe("acc1");

    const pending = compraSchema.parse({ ...base, alreadyPaid: false, paidAccountId: "acc1" });
    expect(pending).not.toHaveProperty("paidFromAccountId");
  });
});
