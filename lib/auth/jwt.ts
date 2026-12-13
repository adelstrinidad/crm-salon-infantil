// Pure JWT session logic — jose only, NO next/headers import, so it is safe to
// use from both the edge proxy (proxy.ts) and Node server code (session.ts).
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { isUserRole, type UserRole } from "./roles";

export const COOKIE_NAME = "session";

// Two-window session model (no server-side store needed):
//   - IDLE window  → the JWT `exp`. Each authenticated request re-mints the
//     token (proxy), so this is a true inactivity timeout: no traffic for this
//     long ⇒ the token expires and the user must log in again.
//   - ABSOLUTE cap → the `aexp` claim, fixed at login. Even with constant
//     activity the session can't outlive this, bounding a stolen token.
export const IDLE_MAX_AGE_SECONDS = 30 * 60; // 30 min of inactivity
export const ABSOLUTE_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 h hard cap

// Who the session belongs to. `role` is a snapshot from login, good enough for
// the proxy to route by; server code re-reads the user from the DB
// (getCurrentUser) so a demotion or deactivation applies on the next request.
export type SessionIdentity = { sub: string; role: UserRole };
export type SessionClaims = JWTPayload & SessionIdentity & { aexp: number };

// Fail fast: an unset/empty AUTH_SECRET would otherwise become an empty HMAC
// key, making every JWT forgeable. Validate once at module load instead of a
// `!` non-null assertion that silently passes `undefined` through.
function getSecret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET must be set and at least 32 chars. Generate with: openssl rand -base64 32",
    );
  }
  return new TextEncoder().encode(value);
}

const secret = getSecret();

// Mint a token whose idle `exp` is IDLE_MAX_AGE_SECONDS from now and whose
// absolute deadline is `aexp` (carried across refreshes).
export async function signToken(identity: SessionIdentity, aexp: number): Promise<string> {
  return new SignJWT({ role: identity.role, aexp })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(identity.sub)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + IDLE_MAX_AGE_SECONDS)
    .sign(secret);
}

export function freshAbsoluteDeadline(): number {
  return Math.floor(Date.now() / 1000) + ABSOLUTE_MAX_AGE_SECONDS;
}

// Verify a raw token: valid HS256 signature, not past idle `exp` (jose
// enforces), carries an identity (`sub` + a known `role`), and not past the
// absolute cap. Pre-RBAC tokens (`{ authenticated: true }`, no `sub`) fail
// here, so everyone logs in again once after the upgrade.
export async function verifyToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || payload.sub.length === 0) return null;
    if (!isUserRole(payload.role)) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.aexp !== "number" || now >= payload.aexp) return null;
    return payload as SessionClaims;
  } catch {
    return null;
  }
}

// Slide the idle window forward on activity, preserving identity and the
// absolute deadline. Returns a new token, or null if the session is no longer
// valid.
export async function refreshToken(token: string): Promise<string | null> {
  const claims = await verifyToken(token);
  if (!claims) return null;
  return signToken({ sub: claims.sub, role: claims.role }, claims.aexp);
}
