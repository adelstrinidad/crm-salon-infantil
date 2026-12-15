import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  prisma,
  resetDb,
  makeEvent,
  makeAccount,
  makeInsumo,
  makeMovement,
  makeUser,
  TEST_ACTORS,
} from "./setup/db";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import { __resetAll } from "@/lib/auth/rateLimit";
import { registrarCobro } from "@/lib/events/eventService";
import {
  startConsumos,
  addConsumo,
  closeConsumos,
  cobrarConsumosCliente,
  getEventConsumos,
} from "@/lib/consumos/consumoService";
import { reverseCobro } from "@/lib/finanzas/cobroReversal";
import { computeAccountBalance } from "@/lib/finanzas/balance";
import { summarizeEventIncome } from "@/lib/events/eventIncome";

// "Anular cobro": a cobro of the event, or the payment of its consumos bill, is
// undone without erasing it. The original INGRESO stays, flagged reversedAt; a
// compensating EGRESO of the same amount nets the account; the event's state or
// the consumo lines go back to what they were before the cobro. A movement
// written by a flow can't be edited or deleted from Movimientos instead.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { anularCobroAction } = await import("@/app/(dashboard)/eventos/[id]/actions");
const { updateMovementAction, deleteMovementAction } = await import("@/app/(dashboard)/finanzas/actions");

const reason = { reason: "error-monto" as const };
const at = (day: number) => new Date(2026, 5, day, 12, 0);

beforeEach(async () => {
  await resetDb();
  __resetAll();
  cookieToken = undefined;
});

async function balanceOf(accountId: string) {
  const account = await prisma.account.findUniqueOrThrow({
    where: { id: accountId },
    include: { movements: true, inbound: true },
  });
  return computeAccountBalance(account.movements, account.inbound);
}

async function paidEvent() {
  const event = await makeEvent({ state: "RESERVADO", totalPrice: 100_000_00 });
  const account = await makeAccount();
  const sena = await registrarCobro(event.id, { accountId: account.id, amount: 40_000_00, description: "", date: at(1) });
  const resto = await registrarCobro(event.id, { accountId: account.id, amount: 60_000_00, description: "", date: at(2) });
  expect(resto.newState).toBe("PAGADO");
  return { event, account, sena: sena.movement, resto: resto.movement };
}

describe("reverseCobro — cobro del evento", () => {
  it("keeps the original, posts a compensating EGRESO and steps the state back", async () => {
    const { event, account, resto } = await paidEvent();

    expect(await reverseCobro(resto.id, reason, TEST_ACTORS)).toEqual({ ok: true, eventId: event.id });

    const original = await prisma.movement.findUniqueOrThrow({ where: { id: resto.id } });
    expect(original.reversedAt).toBeInstanceOf(Date);
    const compensating = await prisma.movement.findFirstOrThrow({ where: { kind: "reversal" } });
    expect(compensating).toMatchObject({
      type: "EGRESO",
      amount: 60_000_00,
      accountId: account.id,
      eventId: event.id,
    });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("SENADO");
    expect(await balanceOf(account.id)).toBe(40_000_00);
    expect(await prisma.reversedPayment.findFirstOrThrow()).toMatchObject({
      kind: "cobro",
      amount: 60_000_00,
      originalMovementId: resto.id,
      reversalMovementId: compensating.id,
    });
  });

  it("the event's cobrado and saldo skip it, and the next cobro counts from there", async () => {
    const { event, account, resto } = await paidEvent();
    await reverseCobro(resto.id, reason, TEST_ACTORS);

    const movements = await prisma.movement.findMany({ where: { eventId: event.id } });
    expect(summarizeEventIncome(movements, event.totalPrice)).toMatchObject({
      cobrado: 40_000_00,
      saldo: 60_000_00,
    });

    const again = await registrarCobro(event.id, { accountId: account.id, amount: 60_000_00, description: "", date: at(3) });
    expect(again.newState).toBe("PAGADO");
  });

  it("annulling every cobro takes the event back to RESERVADO", async () => {
    const { event, sena, resto } = await paidEvent();
    await reverseCobro(resto.id, reason, TEST_ACTORS);
    await reverseCobro(sena.id, reason, TEST_ACTORS);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("RESERVADO");
  });

  it("leaves a running event's state alone", async () => {
    const { event, resto } = await paidEvent();
    await prisma.event.update({ where: { id: event.id }, data: { state: "EN_CURSO" } });
    await reverseCobro(resto.id, reason, TEST_ACTORS);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("EN_CURSO");
  });

  it("refuses a second annulment and anything that isn't a cobro", async () => {
    const { resto, account } = await paidEvent();
    await reverseCobro(resto.id, reason, TEST_ACTORS);
    expect(await reverseCobro(resto.id, reason, TEST_ACTORS)).toMatchObject({ ok: false, error: /ya fue anulado/ });

    const manual = await makeMovement(account.id, { type: "INGRESO" });
    expect(await reverseCobro(manual.id, reason, TEST_ACTORS)).toMatchObject({ ok: false });
    expect(await prisma.reversedPayment.count()).toBe(1);
  });
});

describe("reverseCobro — cobro de consumos", () => {
  async function paidConsumos() {
    const event = await makeEvent({ state: "RESERVADO" });
    const insumo = await makeInsumo({ stockQty: 10, eventPrice: 1_500_00 });
    await startConsumos(event.id);
    await addConsumo(event.id, { insumoId: insumo.id, tableNumber: 1, qty: 2, payerType: "CLIENTE" });
    await closeConsumos(event.id);
    const account = await makeAccount();
    const { movement } = await cobrarConsumosCliente(event.id, {
      accountId: account.id,
      description: "",
      date: at(1),
    });
    return { event, account, movement };
  }

  it("links the paid lines to their payment", async () => {
    const { event, movement } = await paidConsumos();
    const lines = await getEventConsumos(event.id);
    expect(lines.every((l) => l.paid && l.paidMovementId === movement.id)).toBe(true);
  });

  it("puts the lines back to pending so the bill can be charged again", async () => {
    const { event, account, movement } = await paidConsumos();

    expect(await reverseCobro(movement.id, reason, TEST_ACTORS)).toEqual({ ok: true, eventId: event.id });

    const lines = await getEventConsumos(event.id);
    expect(lines.every((l) => !l.paid && l.paidAt === null && l.paidMovementId === null)).toBe(true);
    expect(await balanceOf(account.id)).toBe(0);
    expect((await prisma.reversedPayment.findFirstOrThrow()).kind).toBe("consumo");

    const again = await cobrarConsumosCliente(event.id, { accountId: account.id, description: "", date: at(2) });
    expect(again.total).toBe(3_000_00);
  });
});

describe("anularCobroAction", () => {
  async function logInAs(role: "ADMIN" | "SUPERVISOR") {
    const user = await makeUser({ role, approvalCode: "codigo-1" });
    cookieToken = await signToken({ sub: user.id, role }, freshAbsoluteDeadline());
    return user;
  }

  it("the ADMIN annuls with an approval code; the audit says who", async () => {
    const { resto } = await paidEvent();
    const admin = await logInAs("ADMIN");

    expect(
      await anularCobroAction({ movementId: resto.id, approverId: admin.id, code: "codigo-1", ...reason }),
    ).toEqual({ ok: true });
    expect(await prisma.reversedPayment.findFirstOrThrow()).toMatchObject({
      actorUserId: admin.id,
      approvedByUserId: admin.id,
    });
  });

  it("a wrong code changes nothing", async () => {
    const { resto } = await paidEvent();
    const admin = await logInAs("ADMIN");

    expect(
      await anularCobroAction({ movementId: resto.id, approverId: admin.id, code: "otro", ...reason }),
    ).toMatchObject({ ok: false });
    expect((await prisma.movement.findUniqueOrThrow({ where: { id: resto.id } })).reversedAt).toBeNull();
  });

  it("a SUPERVISOR gets a 404", async () => {
    const { resto } = await paidEvent();
    const supervisor = await logInAs("SUPERVISOR");

    await expect(
      anularCobroAction({ movementId: resto.id, approverId: supervisor.id, code: "codigo-1", ...reason }),
    ).rejects.toMatchObject({ digest: expect.stringMatching(/404/) });
  });
});

describe("Movimientos can't edit or delete what a flow wrote", () => {
  it("refuses editing or deleting a cobro, and leaves it as it was", async () => {
    const { resto, account } = await paidEvent();
    const admin = await makeUser({ role: "ADMIN", approvalCode: "codigo-1" });
    cookieToken = await signToken({ sub: admin.id, role: "ADMIN" }, freshAbsoluteDeadline());
    const approval = { approverId: admin.id, code: "codigo-1" };

    const edit = await updateMovementAction(
      resto.id,
      { accountId: account.id, type: "INGRESO", amount: "0", date: "2026-06-02" },
      approval,
    );
    expect(edit).toMatchObject({ ok: false, error: /Anulalo desde su origen/ });
    expect(await deleteMovementAction(resto.id, approval)).toMatchObject({ ok: false });
    expect((await prisma.movement.findUniqueOrThrow({ where: { id: resto.id } })).amount).toBe(60_000_00);
  });

  it("still edits a manual movement", async () => {
    const account = await makeAccount();
    const manual = await makeMovement(account.id, { type: "EGRESO", amount: 500_00 });
    const admin = await makeUser({ role: "ADMIN", approvalCode: "codigo-1" });
    cookieToken = await signToken({ sub: admin.id, role: "ADMIN" }, freshAbsoluteDeadline());

    expect(
      await updateMovementAction(
        manual.id,
        { accountId: account.id, type: "EGRESO", amount: "700", date: "2026-06-02" },
        { approverId: admin.id, code: "codigo-1" },
      ),
    ).toEqual({ ok: true });
  });
});
