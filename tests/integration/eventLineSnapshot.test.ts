import { describe, it, expect, beforeEach } from "vitest";
import {
  resetDb,
  makeAccount,
  makeEvent,
  makeProvider,
  makeService,
  makeStaff,
  prisma,
  TEST_ACTOR,
} from "./setup/db";
import { recomputeEventTotalPrice } from "@/lib/events/eventService";
import { addServiceToEvent, removeServiceFromEvent } from "@/lib/events/eventServiceLines";
import { addBonificadoToEvent, removeBonificadoFromEvent } from "@/lib/events/eventBonificadoLines";
import { addStaffToEvent, removeStaffFromEvent, setStaffActualMinutes } from "@/lib/events/eventStaffLines";
import { getEventWithAll } from "@/lib/events/eventProviderLines";
import { computeEventFinancials } from "@/lib/events/financials";
import { getEventGroupedByType } from "@/lib/reports/reportsService";
import { getRemovedPayments, settleServicePayment, settleStaffPayment } from "@/lib/pagos/pagosService";

// An event keeps the prices, costs and hourly rates it was agreed with: editing
// the catalog afterwards must never move it. Money in cents.

beforeEach(async () => {
  await resetDb();
});

const figuresOf = async (eventId: string) => computeEventFinancials(await getEventWithAll(eventId));

const raiseService = (id: string, values: { cost: number; price: number }) =>
  prisma.service.update({ where: { id }, data: values });
const raiseStaff = (id: string, hourlyRate: number) => prisma.staff.update({ where: { id }, data: { hourlyRate } });

async function eventWithEveryLine() {
  const event = await makeEvent({ state: "RESERVADO", startAt: new Date("2026-06-10T15:00:00") });
  const prestador = await makeProvider();
  const service = await makeService({ cost: 200, price: 1000, prestadorId: prestador.id });
  const gift = await makeService({ cost: 50, price: 300 });
  const staff = await makeStaff({ hourlyRate: 600 });
  await addServiceToEvent(event.id, service.id, 3);
  await addBonificadoToEvent(event.id, gift.id, 2);
  await addStaffToEvent(event.id, staff.id, 120);
  await recomputeEventTotalPrice(event.id);
  return { event, service, gift, staff };
}

describe("catalog changes after the event was agreed", () => {
  it("leave the event's figures, total price and report untouched", async () => {
    const { event, service, gift, staff } = await eventWithEveryLine();
    const range = { from: new Date("2026-06-01T00:00:00"), to: new Date("2026-06-30T23:59:59") };
    const before = await figuresOf(event.id);
    const reportBefore = await getEventGroupedByType(range);
    expect(before).toMatchObject({
      servicePrice: 3000,
      serviceCost: 600,
      staffCost: 1200,
      totalBonificado: 600,
      subtotal: 2400,
      profit: 600,
    });

    await raiseService(service.id, { cost: 9000, price: 90000 });
    await raiseService(gift.id, { cost: 9000, price: 90000 });
    await raiseStaff(staff.id, 90000);

    expect(await figuresOf(event.id)).toEqual(before);
    expect(await getEventGroupedByType(range)).toEqual(reportBefore);
    expect(await recomputeEventTotalPrice(event.id)).toBe(2400);
  });

  it("pay what was agreed, not the new catalog value", async () => {
    const { event, service, staff } = await eventWithEveryLine();
    await setStaffActualMinutes(event.id, staff.id, 90);
    await raiseService(service.id, { cost: 9000, price: 90000 });
    await raiseStaff(staff.id, 90000);

    const account = await makeAccount();
    const [serviceLine] = await prisma.eventService.findMany({ where: { eventId: event.id } });
    const [staffLine] = await prisma.eventStaff.findMany({ where: { eventId: event.id } });
    expect((await settleServicePayment(serviceLine.id, account.id)).ok).toBe(true);
    expect((await settleStaffPayment(staffLine.id, account.id)).ok).toBe(true);
    const paid = await prisma.movement.findMany({ where: { type: "EGRESO" }, orderBy: { amount: "asc" } });
    expect(paid.map((m) => m.amount)).toEqual([600, 900]);
  });

  it("audit a removed line at the agreed value", async () => {
    const { event, service, staff } = await eventWithEveryLine();
    await raiseService(service.id, { cost: 9000, price: 90000 });
    await raiseStaff(staff.id, 90000);
    await removeServiceFromEvent(event.id, service.id, TEST_ACTOR);
    await removeStaffFromEvent(event.id, staff.id, TEST_ACTOR);
    const removed = await getRemovedPayments({ kinds: ["service", "staff"] });
    expect(Object.fromEntries(removed.map((r) => [r.kind, r.amount]))).toEqual({ service: 600, staff: 1200 });
  });
});

describe("editing the lines after a catalog change", () => {
  it("changing the quantity or the estimated hours keeps the agreed values", async () => {
    const { event, service, gift, staff } = await eventWithEveryLine();
    await raiseService(service.id, { cost: 9000, price: 90000 });
    await raiseService(gift.id, { cost: 9000, price: 90000 });
    await raiseStaff(staff.id, 90000);
    await addServiceToEvent(event.id, service.id, 4);
    await addBonificadoToEvent(event.id, gift.id, 1);
    await addStaffToEvent(event.id, staff.id, 60);
    expect(await figuresOf(event.id)).toMatchObject({ servicePrice: 4000, totalBonificado: 300, staffCost: 600 });
  });

  it("removing and adding a service again takes the current catalog values", async () => {
    const { event, service } = await eventWithEveryLine();
    await raiseService(service.id, { cost: 500, price: 2000 });
    await removeServiceFromEvent(event.id, service.id, TEST_ACTOR);
    await addServiceToEvent(event.id, service.id, 1);
    expect(await figuresOf(event.id)).toMatchObject({ servicePrice: 2000, serviceCost: 500 });
  });

  it("a new event uses the new catalog values", async () => {
    const { service } = await eventWithEveryLine();
    await raiseService(service.id, { cost: 500, price: 2000 });
    const next = await makeEvent();
    await addServiceToEvent(next.id, service.id, 1);
    expect((await figuresOf(next.id)).servicePrice).toBe(2000);
  });
});

// One service has one price per event, or waiving it wouldn't cancel its charge.
describe("a service both charged and waived", () => {
  it("is waived at the price the event charges", async () => {
    const event = await makeEvent();
    const service = await makeService({ price: 1000 });
    await addServiceToEvent(event.id, service.id, 1);
    await raiseService(service.id, { cost: 0, price: 5000 });
    await addBonificadoToEvent(event.id, service.id, 1);
    expect(await recomputeEventTotalPrice(event.id)).toBe(0);
  });

  it("follows the charged price when the service is added later", async () => {
    const event = await makeEvent();
    const service = await makeService({ price: 1000 });
    await addBonificadoToEvent(event.id, service.id, 1);
    await raiseService(service.id, { cost: 0, price: 5000 });
    await addServiceToEvent(event.id, service.id, 1);
    expect(await recomputeEventTotalPrice(event.id)).toBe(0);
    await removeBonificadoFromEvent(event.id, service.id);
    expect(await recomputeEventTotalPrice(event.id)).toBe(5000);
  });
});
