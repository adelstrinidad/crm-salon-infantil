import { prisma } from "@/lib/prisma";
import { summarizeMovements, NOT_ANNULLED_WHERE } from "@/lib/finanzas/balance";
import type { EventState } from "@/lib/events/schema";
import { computeEventFinancials } from "@/lib/events/financials";
import { OWING_STATES } from "@/lib/events/paymentStatus";

type EventFilter = { from: Date; to: Date; state?: EventState };

// Events the balance adds up. A quote isn't sold and a suspended event was
// cancelled, so neither is income — unless the user filters by that state.
const balanceStates = (state?: EventState): EventState[] => (state ? [state] : [...OWING_STATES]);

async function fetchEventsWithLines({ from, to, states }: { from: Date; to: Date; states?: EventState[] }) {
  return prisma.event.findMany({
    where: {
      startAt: { gte: from, lte: to },
      ...(states ? { state: { in: states } } : {}),
    },
    include: {
      services: { include: { service: true } },
      providers: { include: { provider: true } },
      bonificados: { include: { service: true } },
      staff: { include: { staff: true } },
    },
    orderBy: { startAt: "asc" },
  });
}

// Grouped by event type — mirrors Bonete's balance table
export async function getEventGroupedByType({ from, to, state }: EventFilter) {
  const events = await fetchEventsWithLines({ from, to, states: balanceStates(state) });

  const map = new Map<string, {
    count: number;
    servicePrice: number;
    serviceCost: number;
    providerCost: number;
    staffCost: number;
    totalBonificado: number;
    subtotal: number;
    totalCost: number;
    profit: number;
  }>();

  for (const e of events) {
    const f = computeEventFinancials(e);
    const existing = map.get(e.eventType);
    if (existing) {
      existing.count++;
      existing.servicePrice += f.servicePrice;
      existing.serviceCost += f.serviceCost;
      existing.providerCost += f.providerCost;
      existing.staffCost += f.staffCost;
      existing.totalBonificado += f.totalBonificado;
      existing.subtotal += f.subtotal;
      existing.totalCost += f.totalCost;
      existing.profit += f.profit;
    } else {
      map.set(e.eventType, { count: 1, ...f });
    }
  }

  return Array.from(map.entries()).map(([eventType, data]) => ({ eventType, ...data }));
}

// Per-event table — lists every state, each row shows its own
export async function getEventPerformanceReport({ from, to, state }: EventFilter) {
  const events = await fetchEventsWithLines({ from, to, states: state ? [state] : undefined });
  return events.map((e) => ({ id: e.id, name: e.name, eventType: e.eventType, clientName: e.clientName, startAt: e.startAt, state: e.state, totalPrice: e.totalPrice, ...computeEventFinancials(e) }));
}

// Summary cards
export async function getBalanceSummaryCards(from: Date, to: Date, state?: EventState) {
  // Payments for lines of a sold event settle a cost that event already carries.
  // Paying for a quote or a cancelled event is real money out that no counted
  // event covers, so it stays an expense.
  const costAlreadyInEvent = {
    event: { state: { in: [...OWING_STATES, ...balanceStates(state)] } },
  };
  const [events, movements] = await Promise.all([
    fetchEventsWithLines({ from, to, states: balanceStates(state) }),
    // An annulled movement and its compensation cancel out — neither is a cost.
    prisma.movement.findMany({
      where: {
        AND: [{ date: { gte: from, lte: to } }, NOT_ANNULLED_WHERE],
        NOT: [
          { providerPayment: { is: costAlreadyInEvent } },
          { servicePayment: { is: costAlreadyInEvent } },
          { staffPayment: { is: costAlreadyInEvent } },
        ],
      },
      include: { account: true },
    }),
  ]);

  const ingresosEventos = events.reduce((s, e) => {
    const f = computeEventFinancials(e);
    return s + f.subtotal;
  }, 0);
  const egresosEventos = events.reduce((s, e) => {
    const f = computeEventFinancials(e);
    return s + f.totalCost;
  }, 0);

  let otrosEgresos = 0;
  let inversiones = 0;
  for (const m of movements) {
    if (m.type === "INVERSION") inversiones += m.amount;
    else if (m.type === "EGRESO" || m.type === "RETIRO") otrosEgresos += m.amount;
  }

  const balanceTotal = ingresosEventos - egresosEventos - otrosEgresos - inversiones;

  return { ingresosEventos, egresosEventos, otrosEgresos, inversiones, balanceTotal };
}

// All movements in range
export async function getMovementSummary(from: Date, to: Date) {
  const movements = await prisma.movement.findMany({
    where: { date: { gte: from, lte: to } },
    include: { account: true },
    orderBy: { date: "desc" },
  });

  return { movements, ...summarizeMovements(movements) };
}

export async function getMovementsWithoutEvent(from: Date, to: Date) {
  return prisma.movement.findMany({
    where: { eventId: null, date: { gte: from, lte: to } },
    include: { account: true },
    orderBy: { date: "desc" },
  });
}
