import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma, resetDb } from "./setup/db";
import { hashPassword } from "@/lib/auth/password";
import {
  ensureAdminUser,
  getPrimaryAdmin,
  verifyCredentials,
  resetAdminPassword,
  EmailTakenError,
  BOOTSTRAP_ADMIN_NAME,
} from "@/lib/auth/userService";
import { resetPasswordWithApprovalCodeAction, requestPasswordResetAction } from "@/lib/auth/actions";
import { setApprovalCode, CODE_RESET_INVALID_ERROR } from "@/lib/auth/approval";
import { createResetToken, checkResetToken } from "@/lib/auth/resetTokens";
import { __resetAll } from "@/lib/auth/rateLimit";
import {
  listUsersFiltered,
  getUser,
  createUser,
  updateUser,
  adminSetUserPassword,
  UserChangeRefusedError,
} from "@/lib/users/usersService";
import { SELF_LOCKOUT_ERROR, LAST_ADMIN_ERROR } from "@/lib/users/guards";

// requestPasswordResetAction reads the client IP from the request headers.
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "10.0.0.1" }),
}));
vi.mock("@/lib/mail/passwordReset", () => ({
  sendPasswordResetEmail: vi.fn(async () => undefined),
  sendManagerCodeResetEmail: vi.fn(async () => undefined),
}));
const { sendPasswordResetEmail } = await import("@/lib/mail/passwordReset");

const PASSWORD = "claveSegura1";
const CODE = "codigo-encargado";

function newUser(overrides: Partial<Parameters<typeof createUser>[0]> = {}) {
  return createUser({
    name: "Ana Torres",
    email: `ana-${Date.now()}-${Math.random()}@salon.local`,
    role: "PERSONAL",
    password: PASSWORD,
    confirmPassword: PASSWORD,
    ...overrides,
  });
}

beforeEach(async () => {
  await resetDb();
  __resetAll();
  vi.mocked(sendPasswordResetEmail).mockClear();
  vi.stubEnv("ADMIN_EMAIL", "dueno@salon.local");
  vi.stubEnv("ADMIN_PASSWORD_HASH", await hashPassword(PASSWORD));
  vi.stubEnv("MANAGER_CODE_HASH", await hashPassword(CODE));
});

afterEach(() => vi.unstubAllEnvs());

describe("bootstrap admin", () => {
  it("creates the first account from .env as ADMIN with a display name", async () => {
    const user = await ensureAdminUser();
    expect(user).toMatchObject({ role: "ADMIN", active: true, name: BOOTSTRAP_ADMIN_NAME });
    // The bootstrap password sits in a deploy config: replaced on first login.
    expect(user!.mustChangePassword).toBe(true);
  });
});

describe("createUser", () => {
  it("creates a user who can log in with the chosen password", async () => {
    const user = await newUser({ role: "SUPERVISOR" });

    expect(user).toMatchObject({ role: "SUPERVISOR", active: true });
    // The admin chose it, so the user must pick their own on first login.
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(true);
    expect(user).not.toHaveProperty("passwordHash");
    expect(await verifyCredentials(user.email, PASSWORD)).not.toBeNull();
  });

  it("refuses an email already in use", async () => {
    const first = await newUser();
    await expect(newUser({ email: first.email })).rejects.toBeInstanceOf(EmailTakenError);
  });
});

describe("listUsersFiltered", () => {
  const page = { skip: 0, take: 15 };

  it("lists active users first, then by name, without hashes", async () => {
    await newUser({ name: "Zoe" });
    const inactive = await newUser({ name: "Ana" });
    await prisma.user.update({ where: { id: inactive.id }, data: { active: false } });
    await newUser({ name: "Bruno" });

    const { rows, total } = await listUsersFiltered(page);

    expect(total).toBe(3);
    expect(rows.map((u) => u.name)).toEqual(["Bruno", "Zoe", "Ana"]);
    expect(rows[0]).not.toHaveProperty("passwordHash");
  });

  it("filters by name or email, role and status", async () => {
    await newUser({ name: "Ana Torres", email: "ana@salon.local", role: "SUPERVISOR" });
    const bruno = await newUser({ name: "Bruno", email: "bruno@salon.local", role: "PERSONAL" });
    await prisma.user.update({ where: { id: bruno.id }, data: { active: false } });

    expect((await listUsersFiltered({ ...page, q: "torres" })).rows.map((u) => u.name)).toEqual(["Ana Torres"]);
    expect((await listUsersFiltered({ ...page, q: "bruno@" })).total).toBe(1);
    expect((await listUsersFiltered({ ...page, role: "SUPERVISOR" })).rows.map((u) => u.name)).toEqual(["Ana Torres"]);
    expect((await listUsersFiltered({ ...page, active: false })).rows.map((u) => u.name)).toEqual(["Bruno"]);
  });

  it("paginates and keeps the total", async () => {
    for (const name of ["A", "B", "C"]) await newUser({ name });

    const second = await listUsersFiltered({ skip: 2, take: 2 });

    expect(second.total).toBe(3);
    expect(second.rows.map((u) => u.name)).toEqual(["C"]);
  });
});

describe("updateUser", () => {
  it("changes name, email, role and active", async () => {
    const admin = await ensureAdminUser();
    const user = await newUser();

    await updateUser(admin!.id, user.id, {
      name: "Ana T.",
      email: "ana.nueva@salon.local",
      role: "SUPERVISOR",
      active: false,
    });

    expect(await getUser(user.id)).toMatchObject({
      name: "Ana T.",
      email: "ana.nueva@salon.local",
      role: "SUPERVISOR",
      active: false,
    });
  });

  it("locks a deactivated user out of login", async () => {
    const admin = await ensureAdminUser();
    const user = await newUser();
    await updateUser(admin!.id, user.id, { name: user.name, email: user.email, role: "PERSONAL", active: false });

    expect(await verifyCredentials(user.email, PASSWORD)).toBeNull();
  });

  it("drops reset links when the email changes", async () => {
    const admin = await ensureAdminUser();
    const user = await newUser();
    const { token } = await createResetToken(user.id);

    await updateUser(admin!.id, user.id, { name: user.name, email: "otra@salon.local", role: "PERSONAL", active: true });

    expect(await checkResetToken(token)).toMatchObject({ ok: false });
  });

  it("refuses an email another account uses", async () => {
    const admin = await ensureAdminUser();
    const user = await newUser();
    await expect(
      updateUser(admin!.id, user.id, { name: user.name, email: admin!.email, role: "PERSONAL", active: true })
    ).rejects.toBeInstanceOf(EmailTakenError);
  });

  it("refuses an admin demoting themselves", async () => {
    const admin = await ensureAdminUser();
    await newUser({ role: "ADMIN" }); // a second admin exists, still refused

    await expect(
      updateUser(admin!.id, admin!.id, { name: admin!.name, email: admin!.email, role: "SUPERVISOR", active: true })
    ).rejects.toThrow(SELF_LOCKOUT_ERROR);
    expect((await getUser(admin!.id))?.role).toBe("ADMIN");
  });

  it("refuses removing the last active admin", async () => {
    const admin = await ensureAdminUser();
    const other = await newUser({ role: "ADMIN" });
    // `other` demotes the bootstrap admin — fine, `other` remains…
    await updateUser(other.id, admin!.id, { name: admin!.name, email: admin!.email, role: "PERSONAL", active: true });
    // …but nobody can then remove `other`, the last one (here a stale actor id).
    await expect(
      updateUser(admin!.id, other.id, { name: other.name, email: other.email, role: "ADMIN", active: false })
    ).rejects.toThrow(LAST_ADMIN_ERROR);
  });

  it("refuses an unknown user", async () => {
    const admin = await ensureAdminUser();
    await expect(
      updateUser(admin!.id, "no-such-id", { name: "X", email: "x@salon.local", role: "PERSONAL", active: true })
    ).rejects.toBeInstanceOf(UserChangeRefusedError);
  });
});

describe("adminSetUserPassword", () => {
  it("sets a new password and kills pending reset links", async () => {
    const user = await newUser();
    const { token } = await createResetToken(user.id);

    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
    await adminSetUserPassword(user.id, "otraClave99");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(true);

    expect(await verifyCredentials(user.email, "otraClave99")).not.toBeNull();
    expect(await verifyCredentials(user.email, PASSWORD)).toBeNull();
    expect(await checkResetToken(token)).toMatchObject({ ok: false });
  });
});

describe("getPrimaryAdmin / resetAdminPassword (shell scripts)", () => {
  it("targets the oldest ADMIN, not the oldest user", async () => {
    await prisma.user.create({
      data: { email: "mozo@salon.local", name: "Mozo", role: "PERSONAL", passwordHash: "x:y" },
    });
    const admin = await newUser({ role: "ADMIN" });

    expect((await getPrimaryAdmin())?.id).toBe(admin.id);
  });

  it("reactivates the owner it resets", async () => {
    const admin = await ensureAdminUser();
    await prisma.user.update({ where: { id: admin!.id }, data: { active: false } });

    await resetAdminPassword("claveCli1234");

    expect(await verifyCredentials(admin!.email, "claveCli1234")).not.toBeNull();
  });
});

describe("password recovery with several users", () => {
  const reset = (email: string, approvalCode: string) =>
    resetPasswordWithApprovalCodeAction({
      email,
      approvalCode,
      password: "nuevaClave55",
      confirmPassword: "nuevaClave55",
    });

  it("a supervisor resets their own password with their own approval code", async () => {
    await ensureAdminUser();
    const ana = await newUser({ role: "SUPERVISOR" });
    await setApprovalCode(ana.id, "codigo-ana");

    expect(await reset(ana.email, "codigo-ana")).toEqual({ ok: true });
    expect(await verifyCredentials(ana.email, "nuevaClave55")).not.toBeNull();
    // the owner's password is untouched
    expect(await verifyCredentials("dueno@salon.local", PASSWORD)).not.toBeNull();
  });

  it("the owner still resets with the code adopted from MANAGER_CODE_HASH", async () => {
    const owner = await ensureAdminUser();

    expect(await reset(owner!.email, CODE)).toEqual({ ok: true });
  });

  it("someone else's code cannot reset an account — PERSONAL users ask an admin", async () => {
    await ensureAdminUser(); // holds CODE (env bootstrap)
    const carla = await newUser({ role: "PERSONAL" });

    expect(await reset(carla.email, CODE)).toEqual({ ok: false, error: CODE_RESET_INVALID_ERROR });
    expect(await verifyCredentials(carla.email, PASSWORD)).not.toBeNull();
  });

  it("an unknown email gets the same answer as a wrong code", async () => {
    await ensureAdminUser();
    expect(await reset("nadie@salon.local", CODE)).toEqual({
      ok: false,
      error: CODE_RESET_INVALID_ERROR,
    });
  });

  it("refuses an inactive account, even with its own code", async () => {
    const ana = await newUser({ role: "SUPERVISOR" });
    await setApprovalCode(ana.id, "codigo-ana");
    await prisma.user.update({ where: { id: ana.id }, data: { active: false } });

    expect(await reset(ana.email, "codigo-ana")).toMatchObject({ ok: false });
  });

  it("no reset email is sent to an inactive account", async () => {
    const user = await newUser();
    await prisma.user.update({ where: { id: user.id }, data: { active: false } });

    expect(await requestPasswordResetAction({ email: user.email })).toEqual({ ok: true });
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  });
});
