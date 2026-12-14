import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  prisma,
  resetDb,
  makeEvent,
  makeClient,
  makeService,
  makeAccount,
  makeMovement,
  makeUser,
} from "./setup/db";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import { __resetAll } from "@/lib/auth/rateLimit";
import type { EventFormInput } from "@/lib/events/schema";
import { getApprovalOptions } from "@/lib/auth/approval";

// RBAC phase 4: the operations §5 marks "con aprobación" need an active
// ADMIN/SUPERVISOR's own code on top of the caller's role. Real actions, a
// mocked session cookie, the user's role and code read from the test DB.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { cancelEventAction, updateEventAction, deleteEventAction } = await import(
  "@/app/(dashboard)/eventos/actions"
);
const { deleteClientAction } = await import("@/app/(dashboard)/clientes/actions");
const { deleteServiceAction } = await import("@/app/(dashboard)/servicios/actions");
const { updateMovementAction, deleteMovementAction } = await import("@/app/(dashboard)/finanzas/actions");

type User = Awaited<ReturnType<typeof makeUser>>;
let dueno: User; // ADMIN, no code of their own
let ana: User; // SUPERVISOR with a code
let carla: User; // PERSONAL

async function logInAs(user: User) {
  cookieToken = await signToken({ sub: user.id, role: user.role }, freshAbsoluteDeadline());
}

const anaApproves = () => ({ approverId: ana.id, code: "codigo-ana" });
const wrongCode = () => ({ approverId: ana.id, code: "no-es-el-codigo" });

beforeEach(async () => {
  await resetDb();
  __resetAll();
  vi.stubEnv("MANAGER_CODE_HASH", "");
  dueno = await makeUser({ name: "Dueño", role: "ADMIN" });
  ana = await makeUser({ name: "Ana", role: "SUPERVISOR", approvalCode: "codigo-ana" });
  carla = await makeUser({ name: "Carla", role: "PERSONAL" });
  cookieToken = undefined;
});

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return (error as { digest?: string }).digest;
  }
}

describe("cancelar evento", () => {
  it("a SUPERVISOR cancels with a reason and their own code; the event records who and why", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(ana);

    const result = await cancelEventAction(event.id, { ...anaApproves(), reason: "Lluvia" });

    expect(result).toEqual({ ok: true });
    const saved = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(saved).toMatchObject({
      state: "SUSPENDIDO",
      cancelReason: "Lluvia",
      cancelledById: ana.id,
      cancelApprovedById: ana.id,
    });
    expect(saved.cancelledAt).toBeInstanceOf(Date);
  });

  it("the ADMIN can cancel with a supervisor's code", async () => {
    const event = await makeEvent({ state: "SENADO" });
    await logInAs(dueno);

    expect(await cancelEventAction(event.id, { ...anaApproves(), reason: "Pidió el cliente" })).toEqual({ ok: true });
    const saved = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(saved).toMatchObject({ cancelledById: dueno.id, cancelApprovedById: ana.id });
  });

  it("a wrong code leaves the event as it was", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(ana);

    expect(await cancelEventAction(event.id, { ...wrongCode(), reason: "Lluvia" })).toMatchObject({ ok: false });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("RESERVADO");
  });

  it("requires a reason", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(ana);

    expect(await cancelEventAction(event.id, { ...anaApproves(), reason: "   " })).toMatchObject({ ok: false });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("RESERVADO");
  });

  it("refuses a closed event", async () => {
    const event = await makeEvent({ state: "CERRADO" });
    await logInAs(ana);

    expect(await cancelEventAction(event.id, { ...anaApproves(), reason: "x" })).toMatchObject({ ok: false });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("CERRADO");
  });

  it("PERSONAL gets a 404", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(carla);

    expect(await digestOf(cancelEventAction(event.id, { ...anaApproves(), reason: "x" }))).toMatch(/404/);
  });

  it("the edit form can no longer move an event to SUSPENDIDO", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(ana);
    const form: EventFormInput = {
      name: event.name,
      eventType: event.eventType,
      clientName: event.clientName,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      state: "SUSPENDIDO",
    };

    expect(await updateEventAction(event.id, form)).toMatchObject({ ok: false });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("RESERVADO");
  });
});

describe("borrar con aprobación", () => {
  it("deleting an event needs a code", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(dueno);

    expect(await deleteEventAction(event.id, wrongCode())).toMatchObject({ ok: false });
    expect(await prisma.event.count({ where: { id: event.id } })).toBe(1);
    expect(await deleteEventAction(event.id, anaApproves())).toEqual({ ok: true });
    expect(await prisma.event.count({ where: { id: event.id } })).toBe(0);
  });

  it("deleting a client needs a code", async () => {
    const client = await makeClient();
    await logInAs(dueno);

    expect(await deleteClientAction(client.id, { approverId: "", code: "" })).toMatchObject({ ok: false });
    expect(await prisma.client.count()).toBe(1);
    expect(await deleteClientAction(client.id, anaApproves())).toEqual({ ok: true });
    expect(await prisma.client.count()).toBe(0);
  });

  it("deleting a catalog item needs a code", async () => {
    const service = await makeService();
    await logInAs(dueno);

    expect(await deleteServiceAction(service.id, wrongCode())).toMatchObject({ ok: false });
    expect(await deleteServiceAction(service.id, anaApproves())).toEqual({ ok: true });
    expect(await prisma.service.count()).toBe(0);
  });

  it("editing or deleting a movement needs a code", async () => {
    const account = await makeAccount();
    const movement = await makeMovement(account.id);
    await logInAs(dueno);
    const edit = {
      accountId: account.id,
      type: "INGRESO" as const,
      amount: "999",
      date: "2026-12-13",
    };

    expect(await updateMovementAction(movement.id, edit, wrongCode())).toMatchObject({ ok: false });
    expect((await prisma.movement.findUniqueOrThrow({ where: { id: movement.id } })).amount).toBe(movement.amount);
    expect(await updateMovementAction(movement.id, edit, anaApproves())).toEqual({ ok: true });
    expect((await prisma.movement.findUniqueOrThrow({ where: { id: movement.id } })).amount).toBe(99900);

    expect(await deleteMovementAction(movement.id, wrongCode())).toMatchObject({ ok: false });
    expect(await deleteMovementAction(movement.id, anaApproves())).toEqual({ ok: true });
    expect(await prisma.movement.count()).toBe(0);
  });
});

describe("approval dialog outside an event", () => {
  it("preselects the current user when they can approve, nobody otherwise", async () => {
    expect((await getApprovalOptions(ana.id, { general: true })).defaultApproverId).toBe(ana.id);
    // The owner has no code here, so they are not on the list to preselect.
    expect((await getApprovalOptions(dueno.id, { general: true })).defaultApproverId).toBe("");
  });
});
