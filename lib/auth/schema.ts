import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;
// Upper bounds exist for the server, not the user: every check runs scrypt over
// whatever arrives, so an unbounded string is CPU the caller can spend for free
// (login is unauthenticated). The caps are far above any real secret.
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_EMAIL_LENGTH = 254; // RFC 5321 maximum

// Personal approval codes (one per ADMIN/SUPERVISOR) authorize voids, payment
// reversals and the "con código" password reset.
export const MIN_APPROVAL_CODE_LENGTH = 6;
export const MAX_APPROVAL_CODE_LENGTH = 64;

export const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`)
  .max(MAX_PASSWORD_LENGTH, `La contraseña no puede superar los ${MAX_PASSWORD_LENGTH} caracteres`);

export const passwordsMatch = {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
};
export const passwordsMatchCheck = (v: { password: string; confirmPassword: string }) =>
  v.password === v.confirmPassword;

// Reset with one's OWN approval code — the self-service route for an ADMIN or
// SUPERVISOR locked out of their account but present at the venue. The email
// names the account and the code must be that same account's code. PERSONAL
// users have no code: an admin sets their password from /usuarios.
export const approvalCodeResetSchema = z
  .object({
    email: z.string().email("Email inválido").max(MAX_EMAIL_LENGTH, "Email inválido"),
    approvalCode: z
      .string()
      .min(1, "El código de aprobación es requerido")
      .max(MAX_APPROVAL_CODE_LENGTH, "Código de aprobación inválido"),
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatchCheck, passwordsMatch);

// Choosing your own password after an admin set one for you (first login).
export const chooseOwnPasswordSchema = z
  .object({ password: passwordField, confirmPassword: z.string() })
  .refine(passwordsMatchCheck, passwordsMatch);
export type ChooseOwnPasswordInput = z.infer<typeof chooseOwnPasswordSchema>;

// Reset through an emailed single-use link.
export const tokenResetSchema = z
  .object({
    token: z.string().min(1, "Enlace inválido"),
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatchCheck, passwordsMatch);

const approvalCode = z
  .string()
  .min(MIN_APPROVAL_CODE_LENGTH, `El código debe tener al menos ${MIN_APPROVAL_CODE_LENGTH} caracteres`)
  .max(MAX_APPROVAL_CODE_LENGTH, `El código no puede superar los ${MAX_APPROVAL_CODE_LENGTH} caracteres`);

const codesMatch = {
  message: "Los códigos no coinciden",
  path: ["confirmCode"],
};
const codesMatchCheck = (v: { code: string; confirmCode: string }) => v.code === v.confirmCode;

// Setting your own code from /cuenta. Rotating requires the CURRENT one, so a
// logged-in session alone cannot replace the factor that authorizes voids and
// reversals. A first-time set has nothing older to prove, so only the session
// stands behind it and the field is not asked for.
export function changeApprovalCodeSchema(hasCode: boolean) {
  return z
    .object({
      currentCode: z.string().max(MAX_APPROVAL_CODE_LENGTH, "Código actual inválido").optional(),
      code: approvalCode,
      confirmCode: z.string(),
    })
    .refine((v) => !hasCode || !!v.currentCode, {
      message: "El código actual es requerido",
      path: ["currentCode"],
    })
    .refine(codesMatchCheck, codesMatch);
}

// Setting your own code through an emailed link: no current code, the link
// itself is the proof.
export const approvalCodeTokenSchema = z
  .object({
    token: z.string().min(1, "Enlace inválido"),
    code: approvalCode,
    confirmCode: z.string(),
  })
  .refine(codesMatchCheck, codesMatch);

// What every approval-gated operation carries: WHO authorizes (any active
// ADMIN/SUPERVISOR with a code, not necessarily the event's supervisor) and
// that person's code. Spread into each operation's own schema.
export const approvalShape = {
  approverId: z.string().min(1, "Elegí quién autoriza"),
  code: z
    .string()
    .min(1, "Ingresá el código de aprobación")
    .max(MAX_APPROVAL_CODE_LENGTH, "Código de aprobación inválido"),
};
export const approvalInputSchema = z.object(approvalShape);

// Where the approval dialog was opened from, so the server can prefill the
// event's supervisor. A payment reversal names its line and the server resolves
// the event (if any) from it — the client never claims who is in charge.
// `general` covers operations tied to no event (deleting a catalog item, a
// client, a movement): the current user is preselected when they can approve.
export const approvalContextSchema = z.union([
  z.object({ eventId: z.string().min(1) }),
  z.object({ reversal: z.object({ kind: z.string().min(1), id: z.string().min(1) }) }),
  z.object({ general: z.literal(true) }),
]);

export const requestResetSchema = z.object({
  email: z.string().email("Email inválido").max(MAX_EMAIL_LENGTH, "Email inválido"),
});

export type ApprovalCodeResetInput = z.infer<typeof approvalCodeResetSchema>;
export type TokenResetInput = z.infer<typeof tokenResetSchema>;
export type RequestResetInput = z.infer<typeof requestResetSchema>;
export type ChangeApprovalCodeInput = z.infer<ReturnType<typeof changeApprovalCodeSchema>>;
export type ApprovalCodeTokenInput = z.infer<typeof approvalCodeTokenSchema>;
export type ApprovalInput = z.infer<typeof approvalInputSchema>;
export type ApprovalContext = z.infer<typeof approvalContextSchema>;
