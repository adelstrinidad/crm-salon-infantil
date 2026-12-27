import { beforeEach, describe, expect, it } from "vitest";
import {
  makeAccount, makeEvent, makeInsumo, makeProveedor, makeProvider, makeService, makeStaff,
  prisma, resetDb, TEST_ACTOR, TEST_ACTORS,
} from "./setup/db";
import {
  reverseProviderPayment, settleProviderPayment, settleServicePayment, settleStaffPayment,
} from "@/lib/pagos/pagosService";
import { createCompra, deleteCompra, reverseCompraPayment, settleCompraPayment } from "@/lib/compras/compraService";
import { cobrarConsumosCliente, cobrarConsumosInvitado } from "@/lib/consumos/consumoService";
import { recomputeEventTotalPrice, registrarCobro } from "@/lib/events/eventService";
import { reverseCobro } from "@/lib/finanzas/cobroReversal";
import { getAccountsWithBalance } from "@/lib/finanzas/finanzasService";
import { addProviderToEvent, removeProviderFromEvent, setProviderCost } from "@/lib/events/eventProviderLines";
import { addServiceToEvent, removeServiceFromEvent } from "@/lib/events/eventServiceLines";
import { removeStaffFromEvent } from "@/lib/events/eventStaffLines";
import { adjustStock } from "@/lib/stock/stockService";

// Two people (or a double click) doing the same money operation at the same
// time: exactly one may go through, and the books must show it once.

const reason = { reason: "error-monto" as const };
const PAID = { ok: false, error: "Ya está pagado" };
const ANNULLED = { ok: false, error: "Este pago ya fue anulado" };
const AT_ONCE = 5;

beforeEach(resetDb);

async function atOnce<T>(fn: () => Promise<T>) {
  const results = await Promise.allSettled(Array.from({ length: AT_ONCE }, fn));
  return {
    values: results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    failed: results.filter((r) => r.status === "rejected").length,
  };
}

// One success and the rest told why.
function expectOneWinner(results: { values: unknown[]; failed: number }, loser: unknown) {
  expect(results.failed).toBe(0);
  expect(results.values.filter((v) => (v as { ok: boolean }).ok)).toHaveLength(1);
  const losers = results.values.filter((v) => !(v as { ok: boolean }).ok);
  expect(losers).toHaveLength(AT_ONCE - 1);
  for (const l of losers) expect(l).toEqual(loser);
}

async function balanceOf(accountId: string) {
  return (await getAccountsWithBalance()).find((a) => a.id === accountId)!.balance;
}

async function providerLine(cost = 400) {
  const event = await makeEvent({ state: "RESERVADO" });
  const provider = await makeProvider();
  const line = await prisma.eventProvider.create({ data: { eventId: event.id, providerId: provider.id, cost } });
  return { event, provider, line };
}

describe("simultaneous payments post one EGRESO", () => {
  it("prestador", async () => {
    const account = await makeAccount();
    const { line } = await providerLine();
    expectOneWinner(await atOnce(() => settleProviderPayment(line.id, account.id)), PAID);
    expect(await balanceOf(account.id)).toBe(-400);
  });

  it("service backed by a prestador", async () => {
    const account = await makeAccount();
    const event = await makeEvent({ state: "RESERVADO" });
    const provider = await makeProvider();
    const service = await makeService({ cost: 200, prestadorId: provider.id });
    const line = await prisma.eventService.create({ data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, qty: 3 } });
    expectOneWinner(await atOnce(() => settleServicePayment(line.id, account.id)), PAID);
    expect(await balanceOf(account.id)).toBe(-600);
  });

  it("staff", async () => {
    const account = await makeAccount();
    const event = await makeEvent({ state: "RESERVADO" });
    const staff = await makeStaff({ hourlyRate: 1000 });
    const line = await prisma.eventStaff.create({ data: { eventId: event.id, staffId: staff.id, hourlyRate: staff.hourlyRate, actualMinutes: 90 } });
    expectOneWinner(await atOnce(() => settleStaffPayment(line.id, account.id)), PAID);
    expect(await balanceOf(account.id)).toBe(-1500);
  });

  it("purchase", async () => {
    const account = await makeAccount();
    const compra = await purchase(4);
    expectOneWinner(await atOnce(() => settleCompraPayment(compra.id, account.id)), PAID);
    expect(await balanceOf(account.id)).toBe(-200);
  });
});

async function purchase(qty: number) {
  const proveedor = await makeProveedor();
  const insumo = await makeInsumo();
  return createCompra({ proveedorId: proveedor.id, date: new Date(), lines: [{ insumoId: insumo.id, qty, unitCost: 50 }] });
}

describe("simultaneous annulments compensate once", () => {
  it("prestador payment", async () => {
    const account = await makeAccount();
    const { line } = await providerLine();
    await settleProviderPayment(line.id, account.id);
    const results = await atOnce(() => reverseProviderPayment(line.id, reason, TEST_ACTORS));
    expect(results.values.filter((v) => v.ok)).toHaveLength(1);
    expect(await balanceOf(account.id)).toBe(0);
    expect(await prisma.reversedPayment.count()).toBe(1);
  });

  it("purchase payment", async () => {
    const account = await makeAccount();
    const compra = await purchase(2);
    await settleCompraPayment(compra.id, account.id);
    const results = await atOnce(() => reverseCompraPayment(compra.id, reason, TEST_ACTORS));
    expect(results.values.filter((v) => v.ok)).toHaveLength(1);
    expect(await balanceOf(account.id)).toBe(0);
  });

  it("cobro of an event", async () => {
    const account = await makeAccount();
    const event = await makeEvent({ state: "RESERVADO", totalPrice: 1000 });
    const { movement } = await registrarCobro(event.id, cobro(account.id, 1000));
    expectOneWinner(await atOnce(() => reverseCobro(movement.id, reason, TEST_ACTORS)), ANNULLED);
    expect(await balanceOf(account.id)).toBe(0);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("RESERVADO");
  });
});

const cobro = (accountId: string, amount: number) => ({ accountId, amount, description: "", date: new Date() });

describe("simultaneous cobros", () => {
  it("partial cobros that together cover the price leave the event paid", async () => {
    const account = await makeAccount();
    const event = await makeEvent({ state: "RESERVADO", totalPrice: 200 * AT_ONCE });
    const results = await atOnce(() => registrarCobro(event.id, cobro(account.id, 200)));
    expect(results.failed).toBe(0);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state).toBe("PAGADO");
    expect(await balanceOf(account.id)).toBe(200 * AT_ONCE);
  });

  it("a consumos bill is charged once, to the client and to a guest", async () => {
    const account = await makeAccount();
    const insumo = await makeInsumo();
    const event = await makeEvent({ state: "EN_CURSO", consumosStartedAt: new Date(), consumosClosedAt: new Date() });
    const line = { eventId: event.id, insumoId: insumo.id, tableNumber: 1, qty: 2, unitPrice: 100 };
    await prisma.eventConsumo.create({ data: line });
    await prisma.eventConsumo.create({ data: { ...line, payerType: "INVITADO", payerLabel: "Tío" } });
    const pago = { accountId: account.id, description: "", date: new Date() };

    expect((await atOnce(() => cobrarConsumosCliente(event.id, pago))).values).toHaveLength(1);
    expect(await balanceOf(account.id)).toBe(200);
    expect((await atOnce(() => cobrarConsumosInvitado(event.id, "Tío", pago))).values).toHaveLength(1);
    expect(await balanceOf(account.id)).toBe(400);
  });
});

describe("price and paid state stay in step", () => {
  it("raising the price of a paid event makes it owe; lowering it back makes it paid", async () => {
    const account = await makeAccount();
    const event = await makeEvent({ state: "RESERVADO" });
    const [base, extra] = [await makeService({ price: 1000 }), await makeService({ price: 500 })];
    const state = async () => (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).state;
    await addServiceToEvent(event.id, base.id);
    await recomputeEventTotalPrice(event.id);
    await registrarCobro(event.id, cobro(account.id, 1000));
    expect(await state()).toBe("PAGADO");

    await addServiceToEvent(event.id, extra.id);
    await recomputeEventTotalPrice(event.id);
    expect(await state()).toBe("SENADO");

    await removeServiceFromEvent(event.id, extra.id, TEST_ACTOR);
    await recomputeEventTotalPrice(event.id);
    expect(await state()).toBe("PAGADO");
  });

  it("services added at the same time all reach the price", async () => {
    const event = await makeEvent();
    const services = await Promise.all([100, 20, 3].map((price) => makeService({ price })));
    await Promise.all(
      services.map(async (s) => {
        await addServiceToEvent(event.id, s.id);
        await recomputeEventTotalPrice(event.id);
      }),
    );
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).totalPrice).toBe(123);
  });
});

describe("a paid line can't change until its payment is annulled", () => {
  const LOCKED = /anulá el pago/;

  it("prestador: cost, re-adding and removing", async () => {
    const account = await makeAccount();
    const { event, provider, line } = await providerLine();
    await settleProviderPayment(line.id, account.id);
    await expect(setProviderCost(event.id, provider.id, 999)).rejects.toThrow(LOCKED);
    await expect(addProviderToEvent(event.id, provider.id, 999)).rejects.toThrow(LOCKED);
    await expect(removeProviderFromEvent(event.id, provider.id, TEST_ACTOR)).rejects.toThrow(LOCKED);
    expect(await prisma.removedEventLine.count()).toBe(0);

    await reverseProviderPayment(line.id, reason, TEST_ACTORS);
    await setProviderCost(event.id, provider.id, 999);
    await removeProviderFromEvent(event.id, provider.id, TEST_ACTOR);
    expect(await prisma.eventProvider.count()).toBe(0);
  });

  it("service and staff", async () => {
    const event = await makeEvent();
    const [service, staff] = [await makeService(), await makeStaff()];
    await prisma.eventService.create({ data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, paid: true } });
    await prisma.eventStaff.create({ data: { eventId: event.id, staffId: staff.id, hourlyRate: staff.hourlyRate, paid: true } });
    await expect(addServiceToEvent(event.id, service.id, 5)).rejects.toThrow(LOCKED);
    await expect(removeServiceFromEvent(event.id, service.id, TEST_ACTOR)).rejects.toThrow(LOCKED);
    await expect(removeStaffFromEvent(event.id, staff.id, TEST_ACTOR)).rejects.toThrow(LOCKED);
  });
});

describe("other balances", () => {
  it("a leftover destination on a non-transfer never credits a second account", async () => {
    const [a, b] = [await makeAccount(), await makeAccount()];
    await prisma.movement.create({ data: { accountId: a.id, toAccountId: b.id, type: "INGRESO", amount: 700, date: new Date() } });
    expect(await balanceOf(a.id)).toBe(700);
    expect(await balanceOf(b.id)).toBe(0);
  });

  it("simultaneous stock exits never take more than there is, and match the ledger", async () => {
    const insumo = await makeInsumo({ stockQty: 7 });
    const results = await atOnce(() => adjustStock({ insumoId: insumo.id, kind: "merma", delta: -3 }));
    expect(results.values).toHaveLength(2);
    expect((await prisma.insumo.findUniqueOrThrow({ where: { id: insumo.id } })).stockQty).toBe(1);
    const { _sum } = await prisma.stockMovement.aggregate({ where: { insumoId: insumo.id }, _sum: { delta: true } });
    expect(_sum.delta).toBe(-6);
  });

  it("deleting a purchase already used up is refused and changes nothing", async () => {
    const compra = await purchase(5);
    const { insumoId } = await prisma.compraLine.findFirstOrThrow({ where: { compraId: compra.id } });
    await adjustStock({ insumoId, kind: "merma", delta: -1 });
    await expect(deleteCompra(compra.id)).rejects.toThrow(/ya se usó/);
    expect((await prisma.insumo.findUniqueOrThrow({ where: { id: insumoId } })).stockQty).toBe(4);
    expect(await prisma.compra.count()).toBe(1);
  });
});
