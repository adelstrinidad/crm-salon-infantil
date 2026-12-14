import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma, resetDb, makeUser, makeEvent, makeProvider } from "./setup/db";
import { hashPassword } from "@/lib/auth/password";
import {
  verifyApprovalCode,
  ensureApprovalCodeBootstrap,
  listApprovers,
  getApprovalOptions,
  setApprovalCode,
  APPROVAL_INVALID_ERROR,
} from "@/lib/auth/approval";
import {
  changeApprovalCodeAction,
  requestApprovalCodeResetAction,
  resetApprovalCodeWithTokenAction,
  resetWithTokenAction,
} from "@/lib/auth/actions";
import { createResetToken, checkResetToken, RESET_PURPOSE } from "@/lib/auth/resetTokens";
import { verifyCredentials } from "@/lib/auth/userService";
import { __resetAll, RATE_LIMIT } from "@/lib/auth/rateLimit";
import type { CurrentUser } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/roles";

// The session guards read request cookies — there is no request here. The
// guards themselves are covered by session.test.ts and the e2e suite; this
// mock keeps their contract (requireRole refuses other roles) with a
// switchable current user.
const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  requireSession: async () => session.user,
  requireRole: async (...roles: UserRole[]) => {
    if (!session.user || !roles.includes(session.user.role)) throw new Error("NEXT_NOT_FOUND");
    return session.user;
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("@/lib/mail/passwordReset", () => ({
  sendPasswordResetEmail: vi.fn(async () => undefined),
  sendManagerCodeResetEmail: vi.fn(async () => undefined),
}));
const { sendManagerCodeResetEmail } = await import("@/lib/mail/passwordReset");

function signIn(user: { id: string; email: string; name: string; role: UserRole }) {
  session.user = { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: false };
}

const ENV_CODE = "encargado-inicial";

beforeEach(async () => {
  await resetDb();
  __resetAll(); // the approval limiter is in-memory
  session.user = null;
  vi.mocked(sendManagerCodeResetEmail).mockClear();
  vi.stubEnv("MANAGER_CODE_HASH", "");
});

afterEach(() => vi.unstubAllEnvs());

describe("verifyApprovalCode", () => {
  it("accepts an approver's own code and reports the approver", async () => {
    const ana = await makeUser({ name: "Ana", role: "SUPERVISOR", approvalCode: "codigo-ana" });
    expect(await verifyApprovalCode(ana.id, "codigo-ana")).toEqual({
      ok: true,
      approver: { id: ana.id, name: "Ana" },
    });
  });

  it("refuses another approver's code for the chosen user", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    await makeUser({ role: "ADMIN", approvalCode: "codigo-bruno" });
    expect(await verifyApprovalCode(ana.id, "codigo-bruno")).toMatchObject({
      ok: false,
      error: APPROVAL_INVALID_ERROR,
    });
  });

  it("refuses an unknown user id", async () => {
    expect(await verifyApprovalCode("no-existe", "lo-que-sea")).toMatchObject({ ok: false });
  });

  it("refuses an inactive approver even with the right code", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana", active: false });
    expect(await verifyApprovalCode(ana.id, "codigo-ana")).toMatchObject({ ok: false });
  });

  it("a PERSONAL user cannot approve, even with a code left from a former role", async () => {
    const carla = await makeUser({ role: "PERSONAL", approvalCode: "codigo-carla" });
    expect(await verifyApprovalCode(carla.id, "codigo-carla")).toMatchObject({ ok: false });
  });

  it("rate-limits per approver: one locked-out supervisor does not block another", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-bruno" });

    for (let i = 0; i < RATE_LIMIT.MAX_ATTEMPTS; i++) await verifyApprovalCode(ana.id, "malo");

    expect(await verifyApprovalCode(ana.id, "codigo-ana")).toMatchObject({
      ok: false,
      reason: "rate-limited",
    });
    expect(await verifyApprovalCode(bruno.id, "codigo-bruno")).toMatchObject({ ok: true });
  });
});

describe("MANAGER_CODE_HASH bootstrap", () => {
  it("the oldest active ADMIN adopts the env code while nobody has one", async () => {
    vi.stubEnv("MANAGER_CODE_HASH", await hashPassword(ENV_CODE));
    await makeUser({ role: "ADMIN", active: false, createdAt: new Date("2025-01-01") });
    const owner = await makeUser({ role: "ADMIN", createdAt: new Date("2025-02-01") });
    await makeUser({ role: "ADMIN", createdAt: new Date("2025-03-01") });
    await makeUser({ role: "SUPERVISOR", createdAt: new Date("2024-01-01") });

    expect(await verifyApprovalCode(owner.id, ENV_CODE)).toMatchObject({
      ok: true,
      approver: { id: owner.id },
    });
    expect(await prisma.user.count({ where: { approvalCodeHash: { not: null } } })).toBe(1);
  });

  it("is ignored once anyone holds a code — a stale .env cannot resurrect it", async () => {
    const admin = await makeUser({ role: "ADMIN", approvalCode: "codigo-rotado" });
    vi.stubEnv("MANAGER_CODE_HASH", await hashPassword(ENV_CODE));

    await ensureApprovalCodeBootstrap();

    expect((await verifyApprovalCode(admin.id, ENV_CODE)).ok).toBe(false);
    __resetAll();
    expect((await verifyApprovalCode(admin.id, "codigo-rotado")).ok).toBe(true);
  });

  it("lands before a supervisor's first code, so the owner keeps the venue's code", async () => {
    vi.stubEnv("MANAGER_CODE_HASH", await hashPassword(ENV_CODE));
    const owner = await makeUser({ role: "ADMIN" });
    const ana = await makeUser({ role: "SUPERVISOR" });

    await setApprovalCode(ana.id, "codigo-ana");

    expect((await verifyApprovalCode(owner.id, ENV_CODE)).ok).toBe(true);
    expect((await verifyApprovalCode(ana.id, "codigo-ana")).ok).toBe(true);
  });
});

describe("listApprovers / getApprovalOptions", () => {
  it("lists only active ADMIN/SUPERVISOR users that have a code", async () => {
    const ana = await makeUser({ name: "Ana", role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ name: "Bruno", role: "ADMIN", approvalCode: "codigo-bruno" });
    await makeUser({ name: "Sin código", role: "SUPERVISOR" });
    await makeUser({ name: "Inactiva", role: "SUPERVISOR", approvalCode: "x-x-x-x", active: false });
    await makeUser({ name: "Personal", role: "PERSONAL", approvalCode: "y-y-y-y" });

    expect(await listApprovers()).toEqual([
      { id: ana.id, name: "Ana" },
      { id: bruno.id, name: "Bruno" },
    ]);
  });

  it("preselects the event's supervisor, else the current user, else nobody", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ role: "ADMIN", approvalCode: "codigo-bruno" });
    const carla = await makeUser({ role: "PERSONAL" });
    const event = await makeEvent({ state: "EN_CURSO" });
    await prisma.event.update({ where: { id: event.id }, data: { supervisorId: ana.id } });
    const unstarted = await makeEvent();

    expect((await getApprovalOptions(bruno.id, { eventId: event.id })).defaultApproverId).toBe(
      ana.id
    );
    expect(
      (await getApprovalOptions(bruno.id, { eventId: unstarted.id })).defaultApproverId
    ).toBe(bruno.id);
    expect(
      (await getApprovalOptions(carla.id, { reversal: { kind: "compra", id: "x" } }))
        .defaultApproverId
    ).toBe("");
  });

  it("resolves a reversal's event to preselect its supervisor", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ role: "ADMIN", approvalCode: "codigo-bruno" });
    const event = await makeEvent();
    await prisma.event.update({ where: { id: event.id }, data: { supervisorId: ana.id } });
    const provider = await makeProvider();
    const link = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: 1000 },
    });

    const options = await getApprovalOptions(bruno.id, {
      reversal: { kind: "event-provider", id: link.id },
    });
    expect(options.defaultApproverId).toBe(ana.id);
  });
});

describe("changeApprovalCodeAction (own code, /cuenta)", () => {
  it("a supervisor sets a first code with the session alone", async () => {
    const ana = await makeUser({ role: "SUPERVISOR" });
    signIn(ana);

    expect(await changeApprovalCodeAction({ code: "codigo-ana", confirmCode: "codigo-ana" })).toEqual({
      ok: true,
    });
    expect((await verifyApprovalCode(ana.id, "codigo-ana")).ok).toBe(true);
  });

  it("rotating requires the current code", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    signIn(ana);

    expect(
      (await changeApprovalCodeAction({ code: "codigo-nuevo", confirmCode: "codigo-nuevo" })).ok
    ).toBe(false);
    expect(
      await changeApprovalCodeAction({
        currentCode: "no-es-el-actual",
        code: "codigo-nuevo",
        confirmCode: "codigo-nuevo",
      })
    ).toMatchObject({ ok: false });

    __resetAll();
    expect(
      await changeApprovalCodeAction({
        currentCode: "codigo-ana",
        code: "codigo-nuevo",
        confirmCode: "codigo-nuevo",
      })
    ).toEqual({ ok: true });
    expect((await verifyApprovalCode(ana.id, "codigo-nuevo")).ok).toBe(true);
  });

  it("only touches the caller's own code", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ role: "ADMIN", approvalCode: "codigo-bruno" });
    signIn(bruno);

    await changeApprovalCodeAction({
      currentCode: "codigo-bruno",
      code: "codigo-nuevo",
      confirmCode: "codigo-nuevo",
    });

    expect((await verifyApprovalCode(ana.id, "codigo-ana")).ok).toBe(true);
  });

  it("stores a hash, never the plaintext code", async () => {
    const ana = await makeUser({ role: "SUPERVISOR" });
    signIn(ana);
    await changeApprovalCodeAction({ code: "codigo-ana", confirmCode: "codigo-ana" });

    const row = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    expect(row.approvalCodeHash).not.toContain("codigo-ana");
    expect(row.approvalCodeHash).toMatch(/^[0-9a-f]+:[0-9a-f]+$/);
  });

  it("PERSONAL has no code to set", async () => {
    const carla = await makeUser({ role: "PERSONAL" });
    signIn(carla);
    await expect(
      changeApprovalCodeAction({ code: "codigo-carla", confirmCode: "codigo-carla" })
    ).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("approval code recovery by emailed link", () => {
  it("emails a link to the requesting approver, scoped to them", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    signIn(ana);

    expect(await requestApprovalCodeResetAction()).toEqual({ ok: true });

    expect(sendManagerCodeResetEmail).toHaveBeenCalledWith(
      ana.email,
      expect.stringContaining("/recuperar/codigo/")
    );
    const token = await prisma.passwordResetToken.findFirstOrThrow();
    expect(token).toMatchObject({ userId: ana.id, purpose: RESET_PURPOSE.managerCode });
  });

  it("the link sets the new code for its own user only", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const bruno = await makeUser({ role: "ADMIN", approvalCode: "codigo-bruno" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.managerCode);

    expect(
      await resetApprovalCodeWithTokenAction({
        token,
        code: "codigo-por-mail",
        confirmCode: "codigo-por-mail",
      })
    ).toEqual({ ok: true });

    expect((await verifyApprovalCode(ana.id, "codigo-por-mail")).ok).toBe(true);
    expect((await verifyApprovalCode(bruno.id, "codigo-bruno")).ok).toBe(true);
  });

  it("refuses a password-reset link — purposes are not interchangeable", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.password);

    const result = await resetApprovalCodeWithTokenAction({
      token,
      code: "codigo-por-mail",
      confirmCode: "codigo-por-mail",
    });

    expect(result.ok).toBe(false);
    expect((await verifyApprovalCode(ana.id, "codigo-ana")).ok).toBe(true);
  });

  it("refuses an approval-code link as a password reset", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.managerCode);

    const result = await resetWithTokenAction({
      token,
      password: "claveNueva77",
      confirmPassword: "claveNueva77",
    });

    expect(result.ok).toBe(false);
    expect(await verifyCredentials(ana.email, "claveDeTest1")).not.toBeNull();
  });

  it("is single use", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.managerCode);
    const input = { token, code: "codigo-por-mail", confirmCode: "codigo-por-mail" };

    expect(await resetApprovalCodeWithTokenAction(input)).toEqual({ ok: true });
    expect((await resetApprovalCodeWithTokenAction(input)).ok).toBe(false);
  });

  it("refuses a user demoted to PERSONAL after the link was sent", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.managerCode);
    await prisma.user.update({ where: { id: ana.id }, data: { role: "PERSONAL" } });

    const result = await resetApprovalCodeWithTokenAction({
      token,
      code: "codigo-por-mail",
      confirmCode: "codigo-por-mail",
    });

    expect(result.ok).toBe(false);
  });

  it("rotating the code kills that user's outstanding link", async () => {
    const ana = await makeUser({ role: "SUPERVISOR", approvalCode: "codigo-ana" });
    const { token } = await createResetToken(ana.id, RESET_PURPOSE.managerCode);
    signIn(ana);

    await changeApprovalCodeAction({
      currentCode: "codigo-ana",
      code: "codigo-nuevo",
      confirmCode: "codigo-nuevo",
    });

    expect(await checkResetToken(token, RESET_PURPOSE.managerCode)).toMatchObject({ ok: false });
  });
});
