import { describe, it, expect, beforeEach } from "vitest";
import {
  prisma,
  resetDb,
  makeAccount,
  makeService,
  makeProvider,
  makeStaff,
  makeEvent,
  makeMovement,
} from "./setup/db";
import {
  getEventGroupedByType,
  getEventPerformanceReport,
  getBalanceSummaryCards,
  getMovementSummary,
  getMovementsWithoutEvent,
} from "@/lib/reports/reportsService";
import {
  settleProviderPayment,
  settleServicePayment,
  settleStaffPayment,
} from "@/lib/pagos/pagosService";

// Integration tests for the reports service — the heaviest calculation layer:
// it loads events with their service/provider/bonificado lines, runs
// computeEventFinancials over each, and rolls the totals up by event type and
// into the balance summary cards. Money in cents.

const RANGE_FROM = new Date("2026-06-01T00:00:00");
const RANGE_TO = new Date("2026-06-30T23:59:59");

beforeEach(async () => {
  await resetDb();
});

// Build an event with one service line (qty), used across several cases.
async function eventWithService(opts: {
  eventType: string;
  qty: number;
  cost: number;
  price: number;
  startAt?: Date;
  state?: "PRESUPUESTADO" | "RESERVADO" | "SENADO" | "PAGADO" | "EN_CURSO" | "CERRADO" | "SUSPENDIDO";
}) {
  const event = await makeEvent({
    eventType: opts.eventType,
    state: opts.state ?? "RESERVADO",
    startAt: opts.startAt ?? new Date("2026-06-10T15:00:00"),
  });
  const service = await makeService({ cost: opts.cost, price: opts.price });
  await prisma.eventService.create({
    data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, qty: opts.qty },
  });
  return event;
}

describe("getEventGroupedByType", () => {
  it("returns an empty array when there are no events", async () => {
    expect(await getEventGroupedByType({ from: RANGE_FROM, to: RANGE_TO })).toEqual([]);
  });

  it("sums financials per event type", async () => {
    // Two Cumpleaños events, one Casamiento.
    await eventWithService({ eventType: "Cumpleaños", qty: 2, cost: 100, price: 300 });
    await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 50, price: 200 });
    await eventWithService({ eventType: "Casamiento", qty: 1, cost: 1000, price: 5000 });

    const rows = await getEventGroupedByType({ from: RANGE_FROM, to: RANGE_TO });
    const byType = Object.fromEntries(rows.map((r) => [r.eventType, r]));

    // Cumpleaños: prices 600+200=800, costs 200+50=250, profit 550, 2 events
    expect(byType["Cumpleaños"].count).toBe(2);
    expect(byType["Cumpleaños"].servicePrice).toBe(800);
    expect(byType["Cumpleaños"].serviceCost).toBe(250);
    expect(byType["Cumpleaños"].subtotal).toBe(800);
    expect(byType["Cumpleaños"].profit).toBe(550);

    // Casamiento: price 5000, cost 1000, profit 4000, 1 event
    expect(byType["Casamiento"].count).toBe(1);
    expect(byType["Casamiento"].profit).toBe(4000);
  });

  it("includes provider cost and subtracts bonificados", async () => {
    const event = await makeEvent({ eventType: "Cumpleaños", state: "RESERVADO" });
    const service = await makeService({ cost: 200, price: 1000 });
    const bonifService = await makeService({ price: 150 });
    const provider = await makeProvider({ cost: 400 });
    await prisma.eventService.create({ data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, qty: 1 } });
    // Per-event provider cost is explicit; snapshot the catalog cost (400).
    await prisma.eventProvider.create({ data: { eventId: event.id, providerId: provider.id, cost: provider.cost } });
    await prisma.eventBonificado.create({
      data: { eventId: event.id, serviceId: bonifService.id, price: bonifService.price, qty: 2 },
    });

    const [row] = await getEventGroupedByType({ from: RANGE_FROM, to: RANGE_TO });
    expect(row.servicePrice).toBe(1000);
    expect(row.providerCost).toBe(400);
    expect(row.totalBonificado).toBe(300); // 150 * 2
    expect(row.subtotal).toBe(700); // 1000 - 300
    expect(row.totalCost).toBe(600); // 200 + 400
    expect(row.profit).toBe(100); // 700 - 600
  });

  it("respects the date range and state filter", async () => {
    await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 10, price: 100, startAt: new Date("2026-05-01T10:00:00") });
    await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 10, price: 100, startAt: new Date("2026-06-10T10:00:00") });

    const rows = await getEventGroupedByType({ from: RANGE_FROM, to: RANGE_TO });
    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(1);
  });
});

describe("getBalanceSummaryCards", () => {
  it("combines event subtotals/costs with non-event movements", async () => {
    // Event: price 1000, cost 200 → subtotal 1000, totalCost 200
    await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 200, price: 1000 });

    const acc = await makeAccount();
    await makeMovement(acc.id, { type: "EGRESO", amount: 300, date: new Date("2026-06-05") });
    await makeMovement(acc.id, { type: "RETIRO", amount: 100, date: new Date("2026-06-05") });
    await makeMovement(acc.id, { type: "INVERSION", amount: 500, date: new Date("2026-06-05") });

    const cards = await getBalanceSummaryCards(RANGE_FROM, RANGE_TO);
    expect(cards.ingresosEventos).toBe(1000);
    expect(cards.egresosEventos).toBe(200);
    expect(cards.otrosEgresos).toBe(400); // EGRESO 300 + RETIRO 100
    expect(cards.inversiones).toBe(500);
    // 1000 - 200 - 400 - 500
    expect(cards.balanceTotal).toBe(-100);
  });

  it("counts every sold state and leaves out quotes and suspended events", async () => {
    const line = { eventType: "Cumpleaños", qty: 1, cost: 200, price: 1000 };
    for (const state of ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO", "CERRADO"] as const) {
      await eventWithService({ ...line, state });
    }
    await eventWithService({ ...line, state: "PRESUPUESTADO" });
    await eventWithService({ ...line, state: "SUSPENDIDO" });

    const cards = await getBalanceSummaryCards(RANGE_FROM, RANGE_TO);
    expect(cards).toMatchObject({ ingresosEventos: 5000, egresosEventos: 1000, balanceTotal: 4000 });
    const [row] = await getEventGroupedByType({ from: RANGE_FROM, to: RANGE_TO });
    expect(row).toMatchObject({ count: 5, profit: 4000 });
    // The per-event detail still lists all of them.
    expect(await getEventPerformanceReport({ from: RANGE_FROM, to: RANGE_TO })).toHaveLength(7);
  });

  it("shows quotes when the user filters by that state", async () => {
    await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 200, price: 1000, state: "PRESUPUESTADO" });
    const cards = await getBalanceSummaryCards(RANGE_FROM, RANGE_TO, "PRESUPUESTADO");
    expect(cards.ingresosEventos).toBe(1000);
  });

  it("keeps what was paid for a suspended event as an expense", async () => {
    const acc = await makeAccount();
    const event = await makeEvent({ state: "SUSPENDIDO" });
    const provider = await makeProvider({ cost: 400 });
    const line = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: 400 },
    });
    expect((await settleProviderPayment(line.id, acc.id)).ok).toBe(true);

    const cards = await getBalanceSummaryCards(RANGE_FROM, new Date(Date.now() + 60_000));
    expect(cards).toMatchObject({ egresosEventos: 0, otrosEgresos: 400, balanceTotal: -400 });
  });

  // The event already carries what it owes its prestadores and staff. Paying
  // them must not lower the balance a second time.
  it("does not count a paid event line twice", async () => {
    const acc = await makeAccount();
    const event = await eventWithService({ eventType: "Cumpleaños", qty: 1, cost: 0, price: 5000 });
    const provider = await makeProvider({ cost: 400 });
    const backing = await makeProvider();
    const service = await makeService({ cost: 200, price: 0, prestadorId: backing.id });
    const staff = await makeStaff({ hourlyRate: 100 });
    const providerLine = await prisma.eventProvider.create({
      data: { eventId: event.id, providerId: provider.id, cost: 400 },
    });
    const serviceLine = await prisma.eventService.create({
      data: { eventId: event.id, serviceId: service.id, cost: service.cost, price: service.price, qty: 1 },
    });
    const staffLine = await prisma.eventStaff.create({
      data: { eventId: event.id, staffId: staff.id, hourlyRate: staff.hourlyRate, estMinutes: 180, actualMinutes: 180 },
    });
    // Settlements are dated now, so the range has to reach today.
    const to = new Date(Date.now() + 60_000);
    const before = await getBalanceSummaryCards(RANGE_FROM, to);
    expect(before).toMatchObject({ egresosEventos: 900, otrosEgresos: 0, balanceTotal: 4100 });

    expect((await settleProviderPayment(providerLine.id, acc.id)).ok).toBe(true);
    expect((await settleServicePayment(serviceLine.id, acc.id)).ok).toBe(true);
    expect((await settleStaffPayment(staffLine.id, acc.id)).ok).toBe(true);
    expect(await prisma.movement.count({ where: { type: "EGRESO" } })).toBe(3);

    expect(await getBalanceSummaryCards(RANGE_FROM, to)).toEqual(before);
  });

  it("ignores annulled movements and their compensating reversals", async () => {
    const acc = await makeAccount();
    const date = new Date("2026-06-05T12:00:00");
    await makeMovement(acc.id, { type: "EGRESO", amount: 300, date });
    // Annulled cobro: original INGRESO flagged + compensating EGRESO.
    await makeMovement(acc.id, { type: "INGRESO", amount: 700, date, reversedAt: date });
    await makeMovement(acc.id, { type: "EGRESO", kind: "reversal", amount: 700, date });
    // Annulled pago: original EGRESO flagged + compensating INGRESO.
    await makeMovement(acc.id, { type: "EGRESO", amount: 400, date, reversedAt: date });
    await makeMovement(acc.id, { type: "INGRESO", kind: "reversal", amount: 400, date });

    const cards = await getBalanceSummaryCards(RANGE_FROM, RANGE_TO);
    expect(cards.otrosEgresos).toBe(300);
    expect(cards.balanceTotal).toBe(-300);
  });
});

describe("getMovementSummary", () => {
  it("splits ingreso/egreso and computes net", async () => {
    const acc = await makeAccount();
    await makeMovement(acc.id, { type: "INGRESO", amount: 9000, date: new Date("2026-06-15T12:00:00") });
    await makeMovement(acc.id, { type: "EGRESO", amount: 4000, date: new Date("2026-06-15T12:00:00") });

    const summary = await getMovementSummary(RANGE_FROM, RANGE_TO);
    expect(summary.totalIngreso).toBe(9000);
    expect(summary.totalEgreso).toBe(4000);
    expect(summary.net).toBe(5000);
  });

  it("leaves annulled pairs out of the totals but keeps them in the list", async () => {
    const acc = await makeAccount();
    const date = new Date("2026-06-15T12:00:00");
    await makeMovement(acc.id, { type: "INGRESO", amount: 9000, date });
    await makeMovement(acc.id, { type: "INGRESO", amount: 2500, date, reversedAt: date });
    await makeMovement(acc.id, { type: "EGRESO", kind: "reversal", amount: 2500, date });

    const summary = await getMovementSummary(RANGE_FROM, RANGE_TO);
    expect(summary.movements).toHaveLength(3); // money trail stays visible
    expect(summary.totalIngreso).toBe(9000);
    expect(summary.totalEgreso).toBe(0);
    expect(summary.net).toBe(9000);
  });
});

describe("getMovementsWithoutEvent", () => {
  it("returns only movements not linked to an event", async () => {
    const acc = await makeAccount();
    const event = await makeEvent();
    await makeMovement(acc.id, { type: "INGRESO", amount: 1000, eventId: event.id, date: new Date("2026-06-15T12:00:00") });
    await makeMovement(acc.id, { type: "INGRESO", amount: 2000, date: new Date("2026-06-15T12:00:00") });

    const rows = await getMovementsWithoutEvent(RANGE_FROM, RANGE_TO);
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(2000);
    expect(rows[0].eventId).toBeNull();
  });
});
