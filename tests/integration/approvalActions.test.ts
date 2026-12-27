import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  prisma,
  resetDb,
  makeUser,
  makeEvent,
  makeInsumo,
  makeProvider,
  makeStaff,
  makeAccount,
  makeProveedor,
  makeService,
} from "./setup/db";
import {
  startConsumosAction,
  removeConsumoAction,
} from "@/app/(dashboard)/eventos/[id]/consumos-actions";
import { anularPagoAction } from "@/app/(dashboard)/pagos/anular-actions";
import { addConsumo, getEventConsumos } from "@/lib/consumos/consumoService";
import {
  settleProviderPayment,
  settleServicePayment,
  settleStaffPayment,
} from "@/lib/pagos/pagosService";
import { createCompra, settleCompraPayment } from "@/lib/compras/compraService";
import { __resetAll } from "@/lib/auth/rateLimit";
import type { CurrentUser } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/roles";
import { canRole, type PermissionKey } from "@/lib/auth/permissions";

// The two approval-gated operations, exercised through their Server Actions:
// any active ADMIN/SUPERVISOR can authorize with THEIR code, the action reports
// who approved, and the event's supervisor (stamped once by "Iniciar evento")
// never changes because someone else approved.
const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  requireSession: async () => session.user,
  requireRole: async (...roles: UserRole[]) => {
    if (!session.user || !roles.includes(session.user.role)) throw new Error("NEXT_NOT_FOUND");
    return session.user;
  },
  // Same matrix as production, so a role the action refuses still fails here.
  requirePermission: async (key: PermissionKey) => {
    if (!session.user || !canRole(session.user.role, key)) throw new Error("NEXT_NOT_FOUND");
    return session.user;
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function signIn(user: { id: string; email: string; name: string; role: UserRole }) {
  session.user = { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: false };
}

let ana: Awaited<ReturnType<typeof makeUser>>;
let bruno: Awaited<ReturnType<typeof makeUser>>;
let carla: Awaited<ReturnType<typeof makeUser>>;
// The owner: the only role allowed to reverse a payment (pago.anular). Has no
// code of their own here, so every reversal below is authorized by a
// supervisor's code — the two checks are independent.
let dueno: Awaited<ReturnType<typeof makeUser>>;

beforeEach(async () => {
  await resetDb();
  __resetAll();
  vi.stubEnv("MANAGER_CODE_HASH", "");
  ana = await makeUser({ name: "Ana", role: "SUPERVISOR", approvalCode: "codigo-ana" });
  bruno = await makeUser({ name: "Bruno", role: "SUPERVISOR", approvalCode: "codigo-bruno" });
  carla = await makeUser({ name: "Carla", role: "PERSONAL" });
  dueno = await makeUser({ name: "Dueño", role: "ADMIN" });
});

async function supervisorOf(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  return event.supervisorId;
}

describe("startConsumosAction stamps the event's supervisor", () => {
  it("stamps the supervisor who starts the event", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    signIn(ana);

    expect(await startConsumosAction(event.id)).toEqual({ ok: true });
    expect(await supervisorOf(event.id)).toBe(ana.id);
  });

  it("PERSONAL cannot start an event, so they are never stamped as its supervisor", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    signIn(carla);

    await expect(startConsumosAction(event.id)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(await supervisorOf(event.id)).toBeNull();
  });

  it("never changes afterwards, even if another supervisor tries to start it again", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    signIn(ana);
    await startConsumosAction(event.id);

    signIn(bruno);
    expect((await startConsumosAction(event.id)).ok).toBe(false);
    expect(await supervisorOf(event.id)).toBe(ana.id);
  });
});

describe("removeConsumoAction", () => {
  async function eventStartedByAnaWithLine() {
    const event = await makeEvent({ state: "RESERVADO" });
    signIn(ana);
    await startConsumosAction(event.id);
    const insumo = await makeInsumo({ stockQty: 10, eventPrice: 100_00 });
    const line = await addConsumo(event.id, {
      insumoId: insumo.id,
      tableNumber: 1,
      qty: 1,
      payerType: "CLIENTE",
    });
    return { event, line };
  }

  it("accepts another supervisor's own code, reports them, and keeps the event's supervisor", async () => {
    const { event, line } = await eventStartedByAnaWithLine();
    signIn(carla); // a floor employee asks for the void

    const result = await removeConsumoAction(event.id, line.id, {
      reason: "arrepentimiento",
      approverId: bruno.id,
      code: "codigo-bruno",
    });

    expect(result).toEqual({ ok: true, approver: { id: bruno.id, name: "Bruno" } });
    expect(await getEventConsumos(event.id)).toHaveLength(0);
    expect(await supervisorOf(event.id)).toBe(ana.id);
  });

  it("refuses a supervisor's code typed under another approver", async () => {
    const { event, line } = await eventStartedByAnaWithLine();

    const result = await removeConsumoAction(event.id, line.id, {
      reason: "arrepentimiento",
      approverId: ana.id,
      code: "codigo-bruno",
    });

    expect(result.ok).toBe(false);
    expect(await getEventConsumos(event.id)).toHaveLength(1);
  });

  it("a PERSONAL user cannot approve", async () => {
    const { event, line } = await eventStartedByAnaWithLine();
    // Even holding a code (e.g. left over from a former role) does not help.
    const { approvalCodeHash } = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    await prisma.user.update({ where: { id: carla.id }, data: { approvalCodeHash } });

    const result = await removeConsumoAction(event.id, line.id, {
      reason: "arrepentimiento",
      approverId: carla.id,
      code: "codigo-ana",
    });

    expect(result.ok).toBe(false);
    expect(await getEventConsumos(event.id)).toHaveLength(1);
  });
});

describe("anularPagoAction (all four kinds)", () => {
  const reason = { reason: "pago-duplicado" };

  it("only ADMIN may reverse a payment, whatever code is offered", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    const link = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: provider.cost },
    });
    await settleProviderPayment(link.id, (await makeAccount()).id);

    for (const user of [ana, carla]) {
      signIn(user);
      await expect(
        anularPagoAction({ kind: "event-provider", id: link.id, approverId: ana.id, code: "codigo-ana", ...reason }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });

  it("reverses a prestador payment with another supervisor's code and reports them", async () => {
    const event = await makeEvent();
    await prisma.event.update({ where: { id: event.id }, data: { supervisorId: ana.id } });
    const provider = await makeProvider({ cost: 50000 });
    const link = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: provider.cost },
    });
    await settleProviderPayment(link.id, (await makeAccount()).id);
    signIn(dueno);

    const result = await anularPagoAction({
      kind: "event-provider",
      id: link.id,
      approverId: bruno.id,
      code: "codigo-bruno",
      ...reason,
    });

    expect(result).toEqual({ ok: true, approver: { id: bruno.id, name: "Bruno" } });
    expect((await prisma.eventProvider.findUniqueOrThrow({ where: { id: link.id } })).paid).toBe(
      false
    );
    expect(await supervisorOf(event.id)).toBe(ana.id);
  });

  it("reverses a service (prestador) payment", async () => {
    const event = await makeEvent();
    const prestador = await makeProvider();
    const service = await makeService({ cost: 30000, prestadorId: prestador.id });
    const link = await prisma.eventService.create({
      data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, qty: 1 },
    });
    await settleServicePayment(link.id, (await makeAccount()).id);
    signIn(dueno);

    const result = await anularPagoAction({
      kind: "service",
      id: link.id,
      approverId: ana.id,
      code: "codigo-ana",
      ...reason,
    });

    expect(result).toEqual({ ok: true, approver: { id: ana.id, name: "Ana" } });
  });

  it("reverses a staff payment", async () => {
    const event = await makeEvent();
    const staff = await makeStaff({ hourlyRate: 100000 });
    const link = await prisma.eventStaff.create({
      data: { eventId: event.id, staffId: staff.id, hourlyRate: staff.hourlyRate, estMinutes: 60, actualMinutes: 60 },
    });
    await settleStaffPayment(link.id, (await makeAccount()).id);
    signIn(dueno);

    const result = await anularPagoAction({
      kind: "staff",
      id: link.id,
      approverId: bruno.id,
      code: "codigo-bruno",
      ...reason,
    });

    expect(result).toEqual({ ok: true, approver: { id: bruno.id, name: "Bruno" } });
  });

  it("reverses a purchase (compra) payment", async () => {
    const insumo = await makeInsumo({ stockQty: 0 });
    const compra = await createCompra({
      proveedorId: (await makeProveedor()).id,
      date: new Date("2026-06-10T12:00:00"),
      lines: [{ insumoId: insumo.id, qty: 2, unitCost: 500 }],
    });
    await settleCompraPayment(compra.id, (await makeAccount()).id);
    signIn(dueno);

    const result = await anularPagoAction({
      kind: "compra",
      id: compra.id,
      approverId: ana.id,
      code: "codigo-ana",
      ...reason,
    });

    expect(result).toEqual({ ok: true, approver: { id: ana.id, name: "Ana" } });
  });

  it("refuses a wrong code and leaves the payment in place", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    const link = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: provider.cost },
    });
    await settleProviderPayment(link.id, (await makeAccount()).id);
    signIn(dueno);

    const result = await anularPagoAction({
      kind: "event-provider",
      id: link.id,
      approverId: bruno.id,
      code: "codigo-ana",
      ...reason,
    });

    expect(result.ok).toBe(false);
    expect((await prisma.eventProvider.findUniqueOrThrow({ where: { id: link.id } })).paid).toBe(
      true
    );
  });
});
