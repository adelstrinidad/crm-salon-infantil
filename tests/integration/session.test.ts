import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma, resetDb } from "./setup/db";
import { hashPassword } from "@/lib/auth/password";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import type { UserRole } from "@/lib/auth/roles";

// getCurrentUser reads the session cookie through next/headers. There is no
// request in a test, so the cookie store is replaced by one that returns
// whatever token the test put in `cookieToken`.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (cookieToken ? { value: cookieToken } : undefined),
  }),
}));

const { getCurrentUser, requireRole, requireSession } = await import("@/lib/auth/session");

async function makeUser(role: UserRole, overrides: { active?: boolean } = {}) {
  return prisma.user.create({
    data: {
      email: `${role.toLowerCase()}-${Date.now()}-${Math.random()}@salon.local`,
      name: `Usuario ${role}`,
      role,
      passwordHash: await hashPassword("claveSegura1"),
      ...overrides,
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

describe("getCurrentUser", () => {
  it("returns the logged-in user without the password hash", async () => {
    const user = await makeUser("SUPERVISOR");
    await logInAs(user);

    const current = await getCurrentUser();

    expect(current).toEqual({ id: user.id, email: user.email, name: user.name, role: "SUPERVISOR" });
  });

  it("returns null with no cookie", async () => {
    expect(await getCurrentUser()).toBeNull();
  });

  it("returns null once the user is deactivated, even with a valid token", async () => {
    const user = await makeUser("PERSONAL");
    await logInAs(user);
    await prisma.user.update({ where: { id: user.id }, data: { active: false } });

    expect(await getCurrentUser()).toBeNull();
  });

  it("returns null when the user no longer exists", async () => {
    const user = await makeUser("PERSONAL");
    await logInAs(user);
    await prisma.user.delete({ where: { id: user.id } });

    expect(await getCurrentUser()).toBeNull();
  });

  it("trusts the DB role over the role frozen in the token", async () => {
    const user = await makeUser("ADMIN");
    await logInAs(user); // token says ADMIN
    await prisma.user.update({ where: { id: user.id }, data: { role: "PERSONAL" } });

    expect((await getCurrentUser())?.role).toBe("PERSONAL");
  });
});

describe("requireSession / requireRole", () => {
  it("redirects to /login without a session", async () => {
    expect(await digestOf(requireSession())).toMatch(/^NEXT_REDIRECT;.*\/login/);
  });

  it("lets an allowed role through", async () => {
    const admin = await makeUser("ADMIN");
    await logInAs(admin);
    expect((await requireRole("ADMIN")).id).toBe(admin.id);
  });

  it("answers 404 to a role that is not allowed", async () => {
    const personal = await makeUser("PERSONAL");
    await logInAs(personal);
    expect(await digestOf(requireRole("ADMIN"))).toMatch(/404/);
  });

  it("applies a demotion on the next check", async () => {
    const user = await makeUser("ADMIN");
    await logInAs(user);
    await prisma.user.update({ where: { id: user.id }, data: { role: "SUPERVISOR" } });

    expect(await digestOf(requireRole("ADMIN"))).toMatch(/404/);
  });
});
