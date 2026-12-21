// Invalid pesos amounts and the message the form shows under the field
// (lib/validations/money.ts). Forms use noValidate, so these reach the app's
// own validation instead of a native browser popup.
export const InvalidMoney = {
  TOO_MANY_DECIMALS: { value: "1.234", message: "Monto inválido (hasta 2 decimales)" },
  NEGATIVE: { value: "-5", message: "No puede ser negativo" },
  ZERO: { value: "0", message: "Debe ser mayor a 0" },
} as const;
