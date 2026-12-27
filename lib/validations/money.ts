import { z } from "zod";

// Field rules for a pesos amount typed into a form (a string, converted to
// cents later with parsePesosToCents). Forms use noValidate, so these rules
// replace what the browser used to check (min, step="0.01") and show the
// message under the field instead of a native popup.

const PESOS_RE = /^\d+(\.\d{1,2})?$/;
const SIGNED_PESOS_RE = /^-?\d+(\.\d{1,2})?$/;

export const MONEY_MESSAGES = {
  required: "Monto requerido",
  invalid: "Monto inválido (hasta 2 decimales)",
  negative: "No puede ser negativo",
  notPositive: "Debe ser mayor a 0",
} as const;

type PesosOptions = {
  // Empty is rejected instead of read as $0.
  required?: boolean;
  // Zero is rejected (amounts that must move money).
  positive?: boolean;
};

export function pesosString({ required = false, positive = false }: PesosOptions = {}) {
  return z.string().superRefine((raw, ctx) => {
    const v = raw.trim();
    if (v === "") {
      if (required || positive) ctx.addIssue({ code: "custom", message: MONEY_MESSAGES.required });
      return;
    }
    if (v.startsWith("-") && SIGNED_PESOS_RE.test(v)) {
      ctx.addIssue({ code: "custom", message: MONEY_MESSAGES.negative });
      return;
    }
    if (!PESOS_RE.test(v)) {
      ctx.addIssue({ code: "custom", message: MONEY_MESSAGES.invalid });
      return;
    }
    if (positive && Number.parseFloat(v) === 0) {
      ctx.addIssue({ code: "custom", message: MONEY_MESSAGES.notPositive });
    }
  });
}

// Signed variant for amounts that may be negative (an ARQUEO shortfall).
export function isSignedPesos(raw: string): boolean {
  return SIGNED_PESOS_RE.test(raw.trim());
}

// Same rules outside a schema, for inputs that aren't part of a form: the
// message to show, or null when the amount is valid.
export function pesosIssue(raw: string, options?: PesosOptions): string | null {
  const r = pesosString(options).safeParse(raw);
  return r.success ? null : r.error.issues[0].message;
}
