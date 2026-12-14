import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  prisma,
  resetDb,
  makeEvent,
  makeInsumo,
  makeProvider,
  makeClient,
  makeService,
  makeAccount,
  makeMovement,
} from "./setup/db";
import { hashPassword } from "@/lib/auth/password";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import type { UserRole } from "@/lib/auth/roles";
import { startConsumos } from "@/lib/consumos/consumoService";
import type { EventFormInput } from "@/lib/events/schema";

// Real Server Actions called as each role: the permission guard reads the
// session cookie (next/headers, replaced below) and the user's role from the
// test DB. revalidatePath needs a Next request, so it is a no-op here.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (cookieToken ? { value: cookieToken } : undefined),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { createEventAction } = await import("@/app/(dashboard)/eventos/actions");
const { setProviderCostAction } = await import("@/app/(dashboard)/eventos/[id]/providers-actions");
const { registrarCobroAction } = await import("@/app/(dashboard)/eventos/[id]/actions");
const {
  startConsumosAction,
  addConsumoAction,
  closeConsumosAction,
  cobrarConsumosInvitadoAction,
} = await import("@/app/(dashboard)/eventos/[id]/consumos-actions");

const { createClientAction, deleteClientAction } = await import("@/app/(dashboard)/clientes/actions");
const { createServiceAction, deleteServiceAction } = await import("@/app/(dashboard)/servicios/actions");
const { adjustStockAction } = await import("@/app/(dashboard)/insumos/actions");
const { createCompraAction } = await import("@/app/(dashboard)/compras/actions");
const { createAccountAction, createMovementAction, deleteMovementAction } = await import(
  "@/app/(dashboard)/finanzas/actions"
);
const { pagarPersonalAction } = await import("@/app/(dashboard)/pagos/personal/actions");

// The role guard runs before the approval check, so a forbidden role gets the
// 404 whatever it sends. Approval-gated paths are covered in
// approvalRequired.test.ts.
const NO_APPROVAL = { approverId: "", code: "" };

async function logInAs(role: UserRole) {
  const user = await prisma.user.create({
    data: {
      email: `${role.toLowerCase()}-${Date.now()}-${Math.random()}@salon.local`,
      name: `Usuario ${role}`,
      role,
      passwordHash: await hashPassword("claveSegura1"),
    },
  });
  cookieToken = await signToken({ sub: user.id, role }, freshAbsoluteDeadline());
}

// Resolves to the notFound() digest when the guard rejects, or "allowed" when
// the action ran past it (whatever business result it returned).
async function outcome(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "allowed";
  } catch (error) {
    const digest = (error as { digest?: string }).digest;
    if (digest) return digest;
    throw error;
  }
}

async function runningEvent() {
  const event = await makeEvent({ state: "RESERVADO" });
  await startConsumos(event.id);
  return event;
}

beforeEach(async () => {
  await resetDb();
  cookieToken = undefined;
});

describe("PERSONAL (floor staff)", () => {
  beforeEach(() => logInAs("PERSONAL"));

  it("can capture a consumo on a running event", async () => {
    const event = await runningEvent();
    const insumo = await makeInsumo({ stockQty: 5, eventPrice: 100_00 });

    const result = await addConsumoAction(event.id, {
      insumoId: insumo.id,
      tableNumber: 1,
      qty: 1,
      payerType: "CLIENTE",
    });

    expect(result).toEqual({ ok: true });
    expect(await prisma.eventConsumo.count({ where: { eventId: event.id } })).toBe(1);
  });

  it("can reach the guest charge (the business rules then decide)", async () => {
    const event = await runningEvent();
    const pago = { accountId: "", description: "", date: "2026-06-01T12:00:00" };

    expect(await outcome(cobrarConsumosInvitadoAction(event.id, "Tía Ana", pago))).toBe("allowed");
  });

  it("gets a 404 when creating an event", async () => {
    expect(await outcome(createEventAction({} as EventFormInput))).toMatch(/404/);
    expect(await prisma.event.count()).toBe(0);
  });

  it("gets a 404 when starting or closing consumos, and the event is untouched", async () => {
    const reserved = await makeEvent({ state: "RESERVADO" });
    expect(await outcome(startConsumosAction(reserved.id))).toMatch(/404/);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: reserved.id } })).state).toBe(
      "RESERVADO"
    );

    const running = await runningEvent();
    expect(await outcome(closeConsumosAction(running.id))).toMatch(/404/);
    const after = await prisma.event.findUniqueOrThrow({ where: { id: running.id } });
    expect(after.consumosClosedAt).toBeNull();
  });
});

describe("SUPERVISOR", () => {
  beforeEach(() => logInAs("SUPERVISOR"));

  it("can start consumos", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    expect(await startConsumosAction(event.id)).toEqual({ ok: true });
  });

  // Runs the day's events; building them and collecting the saldo are the owner's.
  it("gets a 404 creating an event or collecting its saldo", async () => {
    const event = await makeEvent({ state: "SENADO" });
    expect(await outcome(createEventAction({} as EventFormInput))).toMatch(/404/);
    expect(await outcome(registrarCobroAction(event.id, {} as never))).toMatch(/404/);
    expect(await prisma.movement.count()).toBe(0);
  });

  it("gets a 404 when overriding a provider's per-event cost", async () => {
    const event = await makeEvent();
    const provider = await makeProvider();
    expect(await outcome(setProviderCostAction(event.id, provider.id, 500_00))).toMatch(/404/);
  });
});

describe("ADMIN", () => {
  beforeEach(() => logInAs("ADMIN"));

  it("can override a provider's per-event cost", async () => {
    const event = await makeEvent();
    const provider = await makeProvider();
    await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: 0 },
    });

    expect(await setProviderCostAction(event.id, provider.id, 500_00)).toEqual({ ok: true });
  });
});

describe("no session", () => {
  it("redirects to /login before checking any permission", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    expect(await outcome(startConsumosAction(event.id))).toMatch(/^NEXT_REDIRECT;.*\/login/);
  });
});

// Catálogo, clientes y stock (docs/rbac-plan.md §5): the supervisor runs the
// day's events and adjusts stock, but clients, prices, costs and deletions are
// the owner's; floor staff touch none of it.
describe("catálogo, clientes y stock", () => {
  const client = { name: "Cliente RBAC" };
  const service = { name: "Servicio RBAC", cost: "100", price: "200" };

  it("SUPERVISOR adjusts stock, nothing else", async () => {
    await logInAs("SUPERVISOR");
    const existing = await makeClient();
    const insumo = await makeInsumo({ stockQty: 5 });
    const svc = await makeService();

    expect(await outcome(createClientAction(client))).toMatch(/404/);
    expect(
      await outcome(adjustStockAction({ insumoId: insumo.id, op: "merma", qty: "1" })),
    ).toBe("allowed");
    expect(await outcome(deleteClientAction(existing.id, NO_APPROVAL))).toMatch(/404/);
    expect(await outcome(createServiceAction(service))).toMatch(/404/);
    expect(await outcome(deleteServiceAction(svc.id, NO_APPROVAL))).toMatch(/404/);
    // The guard runs before validation, so an empty purchase is enough here.
    expect(await outcome(createCompraAction({ proveedorId: "", date: "", lines: [] }))).toMatch(/404/);
    expect(await prisma.client.count({ where: { id: existing.id } })).toBe(1);
  });

  it("PERSONAL cannot create a client", async () => {
    await logInAs("PERSONAL");
    expect(await outcome(createClientAction(client))).toMatch(/404/);
    expect(await prisma.client.count()).toBe(0);
  });
});

// Finanzas y pagos are the owner's alone (§5): the supervisor may look at the
// movements of the venue but never creates, edits or pays anything.
describe("finanzas y pagos", () => {
  it("SUPERVISOR and PERSONAL get 404 on every money action", async () => {
    const account = await makeAccount();
    const movement = await makeMovement(account.id);

    for (const role of ["SUPERVISOR", "PERSONAL"] as const) {
      await logInAs(role);
      expect(await outcome(createAccountAction({ name: "Caja RBAC" }))).toMatch(/404/);
      expect(
        await outcome(
          createMovementAction({ accountId: account.id, type: "INGRESO", amount: "100", date: "2026-12-13" }),
        ),
      ).toMatch(/404/);
      expect(await outcome(deleteMovementAction(movement.id, NO_APPROVAL))).toMatch(/404/);
      expect(await outcome(pagarPersonalAction("no-such-line", account.id))).toMatch(/404/);
    }
    expect(await prisma.account.count()).toBe(1);
    expect(await prisma.movement.count()).toBe(1);
  });

  it("ADMIN creates accounts", async () => {
    await logInAs("ADMIN");
    expect(await outcome(createAccountAction({ name: "Caja RBAC" }))).toBe("allowed");
    expect(await prisma.account.count({ where: { name: "Caja RBAC" } })).toBe(1);
  });
});
