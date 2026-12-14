import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  prisma,
  resetDb,
  makeEvent,
  makeClient,
  makeInsumo,
  makeProvider,
  makeAccount,
  makeUser,
} from "./setup/db";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import { __resetAll } from "@/lib/auth/rateLimit";
import { startConsumos, addConsumo } from "@/lib/consumos/consumoService";
import { settleProviderPayment } from "@/lib/pagos/pagosService";
import { listAuditFeed } from "@/lib/audit/auditLog";

// RBAC phase 5: every sensitive operation records WHO did it and WHO
// authorized it. Real actions with a mocked session cookie.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { removeConsumoAction } = await import("@/app/(dashboard)/eventos/[id]/consumos-actions");
const { removeProviderAction } = await import("@/app/(dashboard)/eventos/[id]/providers-actions");
const { cancelEventAction } = await import("@/app/(dashboard)/eventos/actions");
const { anularPagoAction } = await import("@/app/(dashboard)/pagos/anular-actions");
const { deleteClientAction } = await import("@/app/(dashboard)/clientes/actions");
const { updateUserAction } = await import("@/app/(dashboard)/usuarios/actions");

type User = Awaited<ReturnType<typeof makeUser>>;
let dueno: User; // ADMIN
let ana: User; // SUPERVISOR with a code
let carla: User; // PERSONAL

async function logInAs(user: User) {
  cookieToken = await signToken({ sub: user.id, role: user.role }, freshAbsoluteDeadline());
}
const anaApproves = () => ({ approverId: ana.id, code: "codigo-ana" });

beforeEach(async () => {
  await resetDb();
  __resetAll();
  vi.stubEnv("MANAGER_CODE_HASH", "");
  dueno = await makeUser({ name: "Dueño", role: "ADMIN" });
  ana = await makeUser({ name: "Ana", role: "SUPERVISOR", approvalCode: "codigo-ana" });
  carla = await makeUser({ name: "Carla", role: "PERSONAL" });
});

describe("audit tables record who and who authorized", () => {
  it("a consumo void: PERSONAL asks, the supervisor authorizes", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await startConsumos(event.id);
    const insumo = await makeInsumo({ stockQty: 5, eventPrice: 100_00 });
    const line = await addConsumo(event.id, { insumoId: insumo.id, tableNumber: 1, qty: 1, payerType: "CLIENTE" });
    await logInAs(carla);

    await removeConsumoAction(event.id, line.id, { reason: "arrepentimiento", ...anaApproves() });

    expect(await prisma.removedConsumo.findFirstOrThrow()).toMatchObject({
      actorUserId: carla.id,
      actorName: "Carla",
      approvedByUserId: ana.id,
      approvedByName: "Ana",
    });
  });

  it("a payment reversal: the admin asks, the supervisor authorizes", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    const link = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: provider.cost },
    });
    await settleProviderPayment(link.id, (await makeAccount()).id);
    await logInAs(dueno);

    await anularPagoAction({ kind: "event-provider", id: link.id, reason: "pago-duplicado", ...anaApproves() });

    expect(await prisma.reversedPayment.findFirstOrThrow()).toMatchObject({
      actorName: "Dueño",
      approvedByName: "Ana",
    });
  });

  it("a removed event line records who removed it (no approval needed)", async () => {
    const event = await makeEvent();
    const provider = await makeProvider();
    await prisma.eventProvider.create({ data: { eventId: event.id, providerId: provider.id, cost: provider.cost } });
    await logInAs(dueno);

    await removeProviderAction(event.id, provider.id);

    expect(await prisma.removedEventLine.findFirstOrThrow()).toMatchObject({ actorUserId: dueno.id, actorName: "Dueño" });
  });
});

describe("AuditLog", () => {
  it("records an approval-gated delete", async () => {
    const client = await makeClient({ name: "Familia Pérez" });
    await logInAs(dueno);

    await deleteClientAction(client.id, anaApproves());

    expect(await prisma.auditLog.findFirstOrThrow()).toMatchObject({
      action: "cliente.eliminar",
      entityLabel: "Familia Pérez",
      actorName: "Dueño",
      approvedByName: "Ana",
    });
  });

  it("records a cancellation with its reason", async () => {
    const event = await makeEvent({ state: "RESERVADO" });
    await logInAs(dueno);

    await cancelEventAction(event.id, { ...anaApproves(), reason: "Lluvia" });

    expect(await prisma.auditLog.findFirstOrThrow()).toMatchObject({
      action: "evento.cancelar",
      entityLabel: event.name,
      detail: "Lluvia",
    });
  });

  it("nothing is logged when the approval fails", async () => {
    const client = await makeClient();
    await logInAs(dueno);

    await deleteClientAction(client.id, { approverId: ana.id, code: "mal" });

    expect(await prisma.auditLog.count()).toBe(0);
  });

  it("records a role change, but not a name-only edit", async () => {
    await logInAs(dueno);
    const base = { name: carla.name, email: carla.email, role: "PERSONAL" as const, active: true };

    await updateUserAction(carla.id, { ...base, name: "Carla G." });
    expect(await prisma.auditLog.count()).toBe(0);

    await updateUserAction(carla.id, { ...base, name: "Carla G.", role: "SUPERVISOR" });
    expect(await prisma.auditLog.findFirstOrThrow()).toMatchObject({
      action: "usuario.editar",
      detail: "Personal → Supervisor",
      actorName: "Dueño",
      approvedByName: null,
    });
  });
});

describe("listAuditFeed", () => {
  it("merges the sources and shows rows from before F5 without people", async () => {
    // A removal written before F5: no actor columns.
    await prisma.removedEventLine.create({
      data: {
        kind: "service",
        eventId: "viejo",
        eventName: "Evento viejo",
        entityName: "Animación",
        amount: 1000,
        originalCreatedAt: new Date(2026, 0, 1),
        removedAt: new Date(2026, 0, 2),
      },
    });
    const client = await makeClient({ name: "Familia Gómez" });
    await logInAs(dueno);
    await deleteClientAction(client.id, anaApproves());

    const feed = await listAuditFeed();

    expect(feed.map((e) => e.what)).toEqual(["Eliminó un cliente", "Quitó un servicio de un evento"]);
    expect(feed[1]).toMatchObject({ actorName: null, approvedByName: null });
  });
});
