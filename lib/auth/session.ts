import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  COOKIE_NAME,
  ABSOLUTE_MAX_AGE_SECONDS,
  signToken,
  verifyToken,
  freshAbsoluteDeadline,
  type SessionIdentity,
} from "./jwt";
import type { UserRole } from "./roles";
import { canRole, type PermissionKey } from "./permissions";
import { canAccessRoute } from "./routeAccess";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function createSession(user: { id: string; role: UserRole }) {
  const token = await signToken({ sub: user.id, role: user.role }, freshAbsoluteDeadline());
  const cookieStore = await cookies();
  // The cookie lives as long as the absolute cap; the JWT `exp` (idle window)
  // is what actually expires the session, so the browser can still send a
  // now-expired cookie that we reject server-side.
  cookieStore.set(COOKIE_NAME, token, cookieOptions(ABSOLUTE_MAX_AGE_SECONDS));
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

// The identity carried by the cookie, without touching the DB. Use
// getCurrentUser() for anything that grants access: the token's role is a
// login-time snapshot.
export async function getSession(): Promise<SessionIdentity | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const claims = await verifyToken(token);
  return claims ? { sub: claims.sub, role: claims.role } : null;
}

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  // Someone else set this user's password; see requireSession.
  mustChangePassword: boolean;
};

export const CHOOSE_PASSWORD_PATH = "/cambiar-password";

// The logged-in user as the DB sees them NOW. Returns null when there is no
// valid session, or when the user was deleted or deactivated after logging in
// — so turning a user off in /usuarios locks them out on their next request
// instead of when their token happens to expire.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, name: true, role: true, active: true, mustChangePassword: true },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

// Guard for pages and Server Actions: the proxy gates page navigation, but a
// Server Action POST must also verify the session (defense in depth).
// Redirects to /login when there is no active user.
// A user whose password was chosen by someone else (mustChangePassword) is
// sent to pick their own before anything else — pages and actions alike.
export async function requireSession(): Promise<CurrentUser> {
  const user = await requireSessionForPasswordChange();
  if (user.mustChangePassword) redirect(CHOOSE_PASSWORD_PATH);
  return user;
}

// The one guard that lets a mustChangePassword user through: the screen and
// action where they choose their own password.
export async function requireSessionForPasswordChange(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

// Like requireSession, but the user must hold one of `roles`. Anyone else gets
// a 404 — a screen you are not allowed to use should not even confirm it
// exists.
export async function requireRole(...roles: UserRole[]): Promise<CurrentUser> {
  const user = await requireSession();
  if (!roles.includes(user.role)) notFound();
  return user;
}

// The guard every Server Action uses: the user's CURRENT role (from the DB)
// must be allowed `key` in PERMISSIONS. Anyone else gets a 404, like
// requireRole — the UI never offers a forbidden action, so reaching here means
// a hand-crafted request. Approval codes (`approval: true`) are not checked
// here; the action verifies the code itself.
export async function requirePermission(key: PermissionKey): Promise<CurrentUser> {
  const user = await requireSession();
  if (!canRole(user.role, key)) notFound();
  return user;
}

// Server-side half of the route gate. The proxy already routes by the JWT
// role, but that is a login-time snapshot (valid up to 12h); this re-checks
// the screen against the DB role so a demoted user loses it on the next
// request. `route` is the guarded segment's own pattern (e.g.
// "/eventos/[id]/editar"), checked against the same map as the proxy.
export async function requireRouteAccess(route: string): Promise<CurrentUser> {
  const user = await requireSession();
  if (!canAccessRoute(route, user.role)) notFound();
  return user;
}
