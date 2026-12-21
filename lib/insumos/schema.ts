import { z } from "zod/v4";
import { parsePesosToCents } from "@/lib/money";
import { pesosString } from "@/lib/validations/money";

// Supply units. String column in the DB; this map is the single source of truth
// for the dropdown (value → Spanish label) and the Zod enum that validates input.
export const INSUMO_UNIT_LABELS = {
  unidad: "Unidad",
  litro: "Litro",
  kg: "Kilogramo",
  caja: "Caja",
} as const;

export type InsumoUnit = keyof typeof INSUMO_UNIT_LABELS;
export const INSUMO_UNITS = Object.keys(INSUMO_UNIT_LABELS) as [InsumoUnit, ...InsumoUnit[]];

export const insumoFormInputSchema = z.object({
  name: z.string().min(1, "Nombre requerido"),
  unit: z.enum(INSUMO_UNITS),
  // Non-negative whole units. The form registers these inputs with
  // `valueAsNumber`, so the schema validates numbers directly (no coercion).
  stockQty: z.number({ error: "Ingresá un número" }).int("Debe ser un número entero").min(0, "No puede ser negativo"),
  minStock: z.number({ error: "Ingresá un número" }).int("Debe ser un número entero").min(0, "No puede ser negativo"),
  // What the client pays per unit consumed at an event. Pesos string from the
  // form (same pattern as Service cost/price), converted to cents on transform.
  eventPrice: pesosString(),
  notes: z.string().optional(),
});

export type InsumoFormInput = z.infer<typeof insumoFormInputSchema>;

export const insumoSchema = insumoFormInputSchema.transform((data) => ({
  ...data,
  eventPrice: parsePesosToCents(data.eventPrice),
}));

export type InsumoFormValues = z.output<typeof insumoSchema>;

// Quick create from the purchase form ("Nuevo insumo"). No stock field: the
// purchase being recorded is what brings the units in, so the insumo is born
// with stockQty 0 — taking a starting stock here would count it twice.
export const insumoQuickFormInputSchema = insumoFormInputSchema.omit({ stockQty: true });

export type InsumoQuickFormInput = z.infer<typeof insumoQuickFormInputSchema>;

export const insumoQuickSchema = insumoQuickFormInputSchema.transform((data) => ({
  ...data,
  stockQty: 0,
  eventPrice: parsePesosToCents(data.eventPrice),
}));
