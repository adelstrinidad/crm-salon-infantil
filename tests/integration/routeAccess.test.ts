import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma, resetDb } from "./setup/db";
import { hashPassword } from "@/lib/auth/password";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import type { UserRole } from "@/lib/auth/roles";

// requireRouteAccess reads the session cookie through next/headers; there is
// no request in a test, so the store returns whatever token the test set.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (cookieToken ? { value: cookieToken } : undefined),
  }),
}));

const { requireRouteAccess } = await import("@/lib/auth/session");

async function makeUser(role: UserRole) {
  return prisma.user.create({
    data: {
      email: `${role.toLowerCase()}-${Date.now()}-${Math.random()}@salon.local`,
      name: `Usuario ${role}`,
      role,
      passwordHash: await hashPassword("claveSegura1"),
    },
  });
}

async function logInAs(user: { id: string; role: UserRole }) {
  cookieToken = await signToken({ sub: user.id, role: user.role }, freshAbsoluteDeadline());
}

// next/navigation's redirect() / notFound() throw errors tagged with a digest.
async function digestOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return String((error as { digest?: string }).digest);
  }
  throw new Error("expected the guard to throw");
}

beforeEach(async () => {
  await resetDb();
  cookieToken = undefined;
});

describe("requireRouteAccess", () => {
  it("redirects to /login without a session", async () => {
    expect(await digestOf(requireRouteAccess("/clientes"))).toMatch(/^NEXT_REDIRECT;.*\/login/);
  });

  it("lets a role through to a screen the map grants it", async () => {
    const supervisor = await makeUser("SUPERVISOR");
    await logInAs(supervisor);

    expect((await requireRouteAccess("/calendario")).id).toBe(supervisor.id);
    expect((await requireRouteAccess("/eventos/[id]/consumos")).id).toBe(supervisor.id);
  });

  it("answers 404 to a role the map does not grant", async () => {
    const supervisor = await makeUser("SUPERVISOR");
    await logInAs(supervisor);

    expect(await digestOf(requireRouteAccess("/reportes"))).toMatch(/404/);
    expect(await digestOf(requireRouteAccess("/clientes"))).toMatch(/404/);
    expect(await digestOf(requireRouteAccess("/eventos/[id]/editar"))).toMatch(/404/);
  });

  it("uses the DB role, not the one frozen in the token, so a demotion applies at once", async () => {
    const user = await makeUser("ADMIN");
    await logInAs(user); // token still says ADMIN
    await prisma.user.update({ where: { id: user.id }, data: { role: "PERSONAL" } });

    expect(await digestOf(requireRouteAccess("/clientes"))).toMatch(/404/);
    expect(await digestOf(requireRouteAccess("/eventos/nuevo"))).toMatch(/404/);
  });

  it("uses the DB role for a promotion too", async () => {
    const user = await makeUser("PERSONAL");
    await logInAs(user); // token still says PERSONAL
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });

    expect((await requireRouteAccess("/reportes")).id).toBe(user.id);
  });
});
