import { NextRequest, NextResponse } from "next/server";
import {
  COOKIE_NAME,
  ABSOLUTE_MAX_AGE_SECONDS,
  verifyToken,
  refreshToken,
} from "@/lib/auth/jwt";
import { canAccessRoute } from "@/lib/auth/routeAccess";

// Unauthenticated surfaces: login and the password-recovery flow (including
// the /recuperar/<token> link from the reset email).
const PUBLIC_PATHS = ["/login", "/recuperar"];

// Framework-internal requests (dev HMR, etc.) that slip past the matcher are
// not screens, so the role map does not apply to them.
const INTERNAL_PREFIX = "/_next/";

// Rewrite target for a screen the role may not open. No route lives here, so
// Next renders its regular 404 page with a 404 status while the browser keeps
// the URL it asked for — the screen's existence is never confirmed.
const FORBIDDEN_REWRITE = "/__sin-acceso";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const claims = token ? await verifyToken(token) : null;
  if (token && claims) {
    // Navigation gate by the token's role (a login-time snapshot). Restricted
    // sections also re-check the DB role server-side (requireRouteAccess).
    const allowed =
      pathname.startsWith(INTERNAL_PREFIX) || canAccessRoute(pathname, claims.role);
    const res = allowed
      ? NextResponse.next()
      : NextResponse.rewrite(new URL(FORBIDDEN_REWRITE, request.url));
    // Slide the idle window forward on activity: re-mint the token (same
    // absolute deadline, fresh idle `exp`) so an active user stays logged in
    // while an idle one is logged out after the idle window elapses.
    const refreshed = await refreshToken(token);
    if (refreshed) {
      res.cookies.set(COOKIE_NAME, refreshed, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ABSOLUTE_MAX_AGE_SECONDS,
      });
    }
    return res;
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  return NextResponse.redirect(loginUrl);
}

// `api` is excluded on purpose: the only API route (the .ics calendar feed)
// authenticates with its own unguessable token, not the session cookie. ANY
// new route under app/api/** must implement its own auth — it is NOT gated
// here. Static assets are excluded so they serve without a session.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api).*)"],
};
