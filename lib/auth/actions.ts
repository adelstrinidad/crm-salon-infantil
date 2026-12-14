"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import {
  createSession,
  deleteSession,
  requireRole,
  requireSessionForPasswordChange,
  CHOOSE_PASSWORD_PATH,
} from "./session";
import { checkRateLimit, recordFailure, reset } from "./rateLimit";
import {
  APPROVER_ROLES,
  ApprovalCodeNotAllowedError,
  CODE_RESET_INVALID_ERROR,
  hasApprovalCode,
  setApprovalCode,
  verifyApprovalCode,
} from "./approval";
import {
  approvalCodeResetSchema,
  tokenResetSchema,
  chooseOwnPasswordSchema,
  type ChooseOwnPasswordInput,
  requestResetSchema,
  changeApprovalCodeSchema,
  MAX_PASSWORD_LENGTH,
  MAX_EMAIL_LENGTH,
  approvalCodeTokenSchema,
  type ApprovalCodeResetInput,
  type TokenResetInput,
  type RequestResetInput,
  type ChangeApprovalCodeInput,
  type ApprovalCodeTokenInput,
} from "./schema";
import { verifyCredentials, setUserPassword, findUserByEmail } from "./userService";
import { verifyPassword } from "./password";
import { createResetToken, consumeResetToken, RESET_PURPOSE } from "./resetTokens";
import { sendPasswordResetEmail, sendManagerCodeResetEmail } from "@/lib/mail/passwordReset";

// Derive a rate-limit key from the client IP. Behind a proxy/CDN the real IP
// is the first entry of x-forwarded-for; fall back to a constant so the limit
// still applies (globally) when no IP header is present.
async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

// Absolute origin for links inside emails. APP_URL wins (the only value that is
// correct behind a proxy or in a queued job); otherwise fall back to the host
// the request came in on.
async function appOrigin(): Promise<string> {
  const configured = process.env.APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function tooManyAttempts(retryAfterSeconds: number): string {
  const mins = Math.ceil(retryAfterSeconds / 60);
  return `Demasiados intentos. Probá de nuevo en ${mins} minuto${mins !== 1 ? "s" : ""}.`;
}

export async function loginAction(formData: FormData): Promise<{ error?: string }> {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string") {
    return { error: "Credenciales incorrectas" };
  }
  // Refuse oversized input before it reaches scrypt: this endpoint is
  // unauthenticated, so hashing an unbounded string is CPU anyone can spend.
  if (password.length > MAX_PASSWORD_LENGTH || email.length > MAX_EMAIL_LENGTH) {
    return { error: "Credenciales incorrectas" };
  }

  const key = `login:${await clientIp()}`;
  const limit = checkRateLimit(key);
  if (!limit.allowed) return { error: tooManyAttempts(limit.retryAfterSeconds) };

  // verifyCredentials hashes even when the email is unknown, so response time
  // does not reveal whether the account exists.
  const user = await verifyCredentials(email, password);
  if (!user) {
    recordFailure(key);
    return { error: "Credenciales incorrectas" };
  }

  reset(key); // successful login clears the failure counter
  await createSession(user);
  redirect(user.mustChangePassword ? CHOOSE_PASSWORD_PATH : "/eventos");
}

// First login after an admin chose the password: the user picks their own.
// Reusing the temporary one is refused — the admin knows it.
export async function chooseOwnPasswordAction(input: ChooseOwnPasswordInput): Promise<ResetResult> {
  const user = await requireSessionForPasswordChange();
  const parsed = chooseOwnPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const current = await findUserByEmail(user.email);
  if (current && (await verifyPassword(parsed.data.password, current.passwordHash))) {
    return { ok: false, error: "Elegí una contraseña distinta a la que te dieron." };
  }
  await setUserPassword(user.id, parsed.data.password);
  redirect("/eventos");
}

export async function logoutAction() {
  await deleteSession();
  redirect("/login");
}

// ─── Password recovery ────────────────────────────────────────────────────────

export type ResetResult = { ok: true } | { ok: false; error: string };

// Every action below re-validates its input with the same Zod schema the form
// uses on the client: the client check is for UX (no round trip on a typo),
// this one is the trust boundary.

// Route 1 — your own approval code. For an ADMIN/SUPERVISOR who lost the
// password but is at the venue; needs no email infrastructure. The code must
// belong to the account named by the email: nobody resets someone else's
// password with their own code (PERSONAL users ask an admin, /usuarios).
//
// Two limiters: verifyApprovalCode's per-account bucket, plus a per-IP bucket
// because this endpoint is unauthenticated and could otherwise spray guesses
// across every account. Unknown emails, accounts without a code and wrong codes
// all get the same answer (and the same scrypt cost).
export async function resetPasswordWithApprovalCodeAction(
  input: ApprovalCodeResetInput
): Promise<ResetResult> {
  const parsed = approvalCodeResetSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const ipKey = `code-reset:${await clientIp()}`;
  const limit = checkRateLimit(ipKey);
  if (!limit.allowed) return { ok: false, error: tooManyAttempts(limit.retryAfterSeconds) };

  const user = await findUserByEmail(parsed.data.email);
  const approval = await verifyApprovalCode(user?.id ?? "", parsed.data.approvalCode);
  if (!approval.ok || !user) {
    recordFailure(ipKey);
    return {
      ok: false,
      error:
        !approval.ok && approval.reason === "rate-limited"
          ? approval.error
          : CODE_RESET_INVALID_ERROR,
    };
  }

  reset(ipKey);
  await setUserPassword(user.id, parsed.data.password);
  return { ok: true };
}

// Route 2 — emailed single-use link. The answer is identical whether or not the
// address matches an account (no enumeration) and whether or not mail is
// configured; an unconfigured install logs the link to the server console.
export async function requestPasswordResetAction(input: RequestResetInput): Promise<ResetResult> {
  const parsed = requestResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const key = `reset-request:${await clientIp()}`;
  const limit = checkRateLimit(key);
  if (!limit.allowed) return { ok: false, error: tooManyAttempts(limit.retryAfterSeconds) };
  recordFailure(key); // every request counts — this endpoint has no "success"

  // Inactive accounts get no link: they could not log in with it anyway.
  const user = await findUserByEmail(parsed.data.email);
  if (user?.active) {
    const { token } = await createResetToken(user.id);
    const url = `${await appOrigin()}/recuperar/${token}`;
    await sendPasswordResetEmail(user.email, url);
  }
  return { ok: true };
}

// Route 2, step 2 — spend the link and set the new password.
//
// Validation runs BEFORE consuming: a rejected password (too short, mismatched)
// must not burn the single-use link, or a typo would force the user to request
// a new email.
export async function resetWithTokenAction(input: TokenResetInput): Promise<ResetResult> {
  const parsed = tokenResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const consumed = await consumeResetToken(parsed.data.token);
  if (!consumed.ok) return { ok: false, error: consumed.error };

  await setUserPassword(consumed.userId, parsed.data.password);
  return { ok: true };
}

// ─── Personal approval code (/cuenta) ─────────────────────────────────────────
// Each ADMIN/SUPERVISOR manages ONLY their own code. PERSONAL never has one, so
// these actions 404 for them like any screen they cannot use.

// Set or rotate your own code. Rotating requires the CURRENT code (a session
// alone must not replace the factor that authorizes voids and reversals); a
// first-time set has nothing older to prove and stands on the session only.
export async function changeApprovalCodeAction(
  input: ChangeApprovalCodeInput
): Promise<ResetResult> {
  const user = await requireRole(...APPROVER_ROLES);

  const hasCode = await hasApprovalCode(user.id);
  const parsed = changeApprovalCodeSchema(hasCode).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  if (hasCode) {
    const current = await verifyApprovalCode(user.id, parsed.data.currentCode ?? "");
    if (!current.ok) {
      return {
        ok: false,
        error: current.reason === "rate-limited" ? current.error : "El código actual no es correcto",
      };
    }
  }

  await setApprovalCode(user.id, parsed.data.code);
  return { ok: true };
}

// Forgot your code: email a single-use link to YOUR address. Anchors recovery
// in the approver's own mailbox, which nobody else on the floor has, so the
// code stays a real second factor.
export async function requestApprovalCodeResetAction(): Promise<ResetResult> {
  const user = await requireRole(...APPROVER_ROLES);

  const key = `approval-code-reset:${user.id}`;
  const limit = checkRateLimit(key);
  if (!limit.allowed) return { ok: false, error: tooManyAttempts(limit.retryAfterSeconds) };
  recordFailure(key); // every request counts — this endpoint has no "success"

  const { token } = await createResetToken(user.id, RESET_PURPOSE.managerCode);
  const url = `${await appOrigin()}/recuperar/codigo/${token}`;
  await sendManagerCodeResetEmail(user.email, url);
  return { ok: true };
}

// Spend that link and set a new code for the user the link was issued to — and
// only them. The token's purpose is checked, so a password-reset link can never
// set an approval code.
export async function resetApprovalCodeWithTokenAction(
  input: ApprovalCodeTokenInput
): Promise<ResetResult> {
  const parsed = approvalCodeTokenSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const consumed = await consumeResetToken(parsed.data.token, RESET_PURPOSE.managerCode);
  if (!consumed.ok) return { ok: false, error: consumed.error };

  try {
    await setApprovalCode(consumed.userId, parsed.data.code);
  } catch (e) {
    // Demoted or deactivated between requesting and using the link.
    if (e instanceof ApprovalCodeNotAllowedError) return { ok: false, error: e.message };
    throw e;
  }
  return { ok: true };
}

