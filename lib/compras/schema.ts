import { z } from "zod/v4";
import { parsePesosToCents } from "@/lib/money";
import { pesosIssue } from "@/lib/validations/money";
import { parseDateInput } from "@/lib/dates";

// Two-layer schema (see other domain modules): the *input* schema validates the
// raw form strings (RHF works on these); the *output* schema transforms them to
// the typed, cents-based shape the service layer consumes. The server action
// parses with `compraSchema`; the form types itself with `CompraFormInput`.

// Positivity lives here, not only in the transform, so the form shows it under
// the field (client + server run the same rules).
const lineInputSchema = z.object({
  insumoId: z.string().min(1, "Elegí un insumo"),
  qty: z
    .string()
    .min(1, "Cantidad requerida")
    .refine((v) => /^\d+$/.test(v.trim()) && Number.parseInt(v, 10) > 0, "Cantidad inválida"),
  unitCost: z
    .string()
    .min(1, "Costo requerido")
    .refine((v) => pesosIssue(v, { positive: true }) === null, "Costo inválido"),
});

// "Ya está pagada": the purchase was paid when it was bought, so it is recorded
// and settled in one step (EGRESO from `paidAccountId`). Unchecked, the compra
// stays Pendiente and is paid later from Pago proveedores.
export const compraFormInputSchema = z
  .object({
    proveedorId: z.string().min(1, "Elegí un proveedor"),
    date: z.string().min(1, "La fecha es requerida"),
    notes: z.string().optional(),
    lines: z.array(lineInputSchema).min(1, "Agregá al menos un insumo"),
    alreadyPaid: z.boolean().optional(),
    paidAccountId: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.alreadyPaid && !d.paidAccountId) {
      ctx.addIssue({ code: "custom", message: "Elegí la cuenta del pago", path: ["paidAccountId"] });
    }
  });
export type CompraFormInput = z.infer<typeof compraFormInputSchema>;

// Validated, typed purchase ready for the service layer. qty → whole units,
// unitCost → cents (both already checked positive by the input schema).
export const compraSchema = compraFormInputSchema.transform((d) => {
  const lines = d.lines.map((l) => ({
    insumoId: l.insumoId,
    qty: Number.parseInt(l.qty, 10),
    unitCost: parsePesosToCents(l.unitCost),
  }));
  return {
    proveedorId: d.proveedorId,
    date: parseDateInput(d.date),
    // Conditional spread keeps `notes` an optional key (`notes?: string`) so
    // callers may omit it entirely instead of passing `notes: undefined`.
    ...(d.notes ? { notes: d.notes } : {}),
    ...(d.alreadyPaid && d.paidAccountId ? { paidFromAccountId: d.paidAccountId } : {}),
    lines,
  };
});
export type CompraValues = z.output<typeof compraSchema>;
