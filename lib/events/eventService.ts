// Domain layer: all event DB operations live here.
// Server Actions and Route Handlers call these functions — they never import Prisma directly.
import { prisma } from "@/lib/prisma";
import { FINALIZABLE_STATE, FINALIZED_STATE } from "./finalize";
import { hasSaldoPendiente, OWING_STATES } from "./paymentStatus";
import { HOURS_STATES, STARTED_STATES } from "./hoursPending";
import type { CobroValues, EventFormValues, EventState } from "./schema";
import { parseEventSort } from "./listFilters";
import { computeEventFinancials } from "./financials";
import { resolvePaidState, resolveStateAfterPriceChange } from "./paymentState";
import type { Prisma } from "@/app/generated/prisma/client";
import { scopeConstraints, type EventScope } from "./visibility";

export async function listEvents() {
  return prisma.event.findMany({
    orderBy: { startAt: "asc" },
  });
}

// Paginated list for the events table. Returns the page rows plus the total
// count so the UI can render page controls without loading every row.
export async function listEventsPage(opts: { skip: number; take: number }) {
  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      orderBy: { startAt: "desc" },
      skip: opts.skip,
      take: opts.take,
    }),
    prisma.event.count(),
  ]);
  return { rows, total };
}

// Filtered + sorted + paginated list for the events table. Builds a Prisma
// `where` from optional filters (text search, state, type, date range) and an
// `orderBy` from a validated sort string. Returns the page rows plus the total
// matching count so the pager stays correct.
export async function listEventsFiltered(opts: {
  q?: string;
  state?: string;
  eventType?: string;
  from?: Date;
  to?: Date;
  // The role's visibility (lib/events/visibility.ts), applied on top of the
  // user's filters. A scope with a time window ("today") replaces from/to.
  scope?: EventScope;
  now?: Date;
  sort?: string;
  // Only events that still owe part of their price ("Con saldo pendiente").
  saldoPendiente?: boolean;
  // Only started/past events with an employee missing real hours
  // ("Falta registro de horas" — same rule as needsHoursRegistration).
  horasPendientes?: boolean;
  skip: number;
  take: number;
}) {
  const now = opts.now ?? new Date();
  const scope = scopeConstraints(opts.scope ?? "all", now);
  // The role's scope (window, states) is ANDed with the user's own filters.
  const scopeWhere: Prisma.EventWhereInput[] = [];
  if (scope.states) scopeWhere.push({ state: { in: [...scope.states] } });
  if (scope.endsFrom) scopeWhere.push({ endAt: { gte: scope.endsFrom } });
  if (scope.activeDuring) {
    const overlaps = { startAt: { lte: scope.activeDuring.end }, endAt: { gte: scope.activeDuring.start } };
    scopeWhere.push(scope.orRunning ? { OR: [overlaps, { state: "EN_CURSO" }] } : overlaps);
  }

  const where: Prisma.EventWhereInput = {
    ...(opts.q
      ? {
          OR: [
            { name: { contains: opts.q } },
            { clientName: { contains: opts.q } },
          ],
        }
      : {}),
    ...(opts.state ? { state: opts.state as EventState } : {}),
    ...(opts.eventType ? { eventType: opts.eventType } : {}),
    // A scope with its own time window replaces the from/to date filter.
    ...(!scope.activeDuring && (opts.from || opts.to)
      ? {
          startAt: {
            ...(opts.from ? { gte: opts.from } : {}),
            ...(opts.to ? { lte: opts.to } : {}),
          },
        }
      : {}),
    ...(scopeWhere.length ? { AND: scopeWhere } : {}),
  };
  const filters: Prisma.EventWhereInput[] = [where];
  if (opts.horasPendientes) {
    filters.push(
      { state: { in: [...HOURS_STATES] } },
      { staff: { some: { actualMinutes: null } } },
      { OR: [{ state: { in: [...STARTED_STATES] } }, { startAt: { lte: now } }] },
    );
  }
  // The balance is an aggregate over movements, which a Prisma `where` can't
  // express — so resolve the owing ids first and filter the page on them.
  const baseWhere: Prisma.EventWhereInput = filters.length > 1 ? { AND: filters } : where;
  const pageWhere: Prisma.EventWhereInput = opts.saldoPendiente
    ? { AND: [baseWhere, { id: { in: await idsWithSaldoPendiente(baseWhere) } }] }
    : baseWhere;

  const { field, dir } = parseEventSort(opts.sort);

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where: pageWhere,
      orderBy: { [field]: dir },
      skip: opts.skip,
      take: opts.take,
      // Pull just enough to derive the "falta registro de empleados" flag per row.
      include: { staff: { select: { actualMinutes: true } } },
    }),
    prisma.event.count({ where: pageWhere }),
  ]);
  const cobrado = await getCobradoByEvent(events.map((e) => e.id));
  const rows = events.map((e) => ({ ...e, cobrado: cobrado.get(e.id) ?? 0 }));
  return { rows, total };
}

// Live event cobros per event, in cents: INGRESO against the price (kind null
// — consumo payments are outside it), not annulled. Same rule as
// summarizeEventIncome, done in one grouped query for many events.
export async function getCobradoByEvent(eventIds: string[]): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const sums = await prisma.movement.groupBy({
    by: ["eventId"],
    where: { eventId: { in: eventIds }, type: "INGRESO", kind: null, reversedAt: null },
    _sum: { amount: true },
  });
  return new Map(sums.map((g) => [g.eventId as string, g._sum.amount ?? 0]));
}

async function idsWithSaldoPendiente(where: Prisma.EventWhereInput): Promise<string[]> {
  const candidates = await prisma.event.findMany({
    where: { AND: [where, { state: { in: [...OWING_STATES] } }, { totalPrice: { gt: 0 } }] },
    select: { id: true, state: true, totalPrice: true },
  });
  const cobrado = await getCobradoByEvent(candidates.map((e) => e.id));
  return candidates
    .filter((e) => hasSaldoPendiente(e.state, e.totalPrice, cobrado.get(e.id) ?? 0))
    .map((e) => e.id);
}

export async function getEvent(id: string) {
  return prisma.event.findUniqueOrThrow({ where: { id } });
}

// Cancelling (→ SUSPENDIDO) needs a reason and a supervisor's approval, so it
// only happens through cancelEvent(). The plain create/update paths refuse to
// put an event INTO that state; an already-suspended event keeps it.
export class CancelRequiresApprovalError extends Error {
  constructor() {
    super("Para cancelar el evento usá “Cancelar evento”: pide motivo y autorización.");
    this.name = "CancelRequiresApprovalError";
  }
}

export async function createEvent(data: EventFormValues) {
  if (data.state === "SUSPENDIDO") throw new CancelRequiresApprovalError();
  return prisma.event.create({ data });
}

export async function updateEvent(id: string, data: EventFormValues) {
  if (data.state === "SUSPENDIDO") {
    const current = await prisma.event.findUniqueOrThrow({ where: { id }, select: { state: true } });
    if (current.state !== "SUSPENDIDO") throw new CancelRequiresApprovalError();
  }
  return prisma.event.update({ where: { id }, data });
}

// A closed event is history and a suspended one is already cancelled.
const UNCANCELLABLE_STATES: readonly EventState[] = ["CERRADO", "SUSPENDIDO"];

export class EventNotCancellableError extends Error {
  constructor() {
    super("Solo se puede cancelar un evento que no esté cerrado ni ya cancelado.");
    this.name = "EventNotCancellableError";
  }
}

// Cancel an event: state SUSPENDIDO plus the record of who asked, who
// authorized and why. The `state: notIn` guard makes it atomic — two
// concurrent cancels cannot both write their reason.
export async function cancelEvent(
  id: string,
  data: { reason: string; cancelledById: string; approvedById: string }
) {
  const updated = await prisma.event.updateMany({
    where: { id, state: { notIn: [...UNCANCELLABLE_STATES] } },
    data: {
      state: "SUSPENDIDO",
      cancelReason: data.reason,
      cancelledAt: new Date(),
      cancelledById: data.cancelledById,
      cancelApprovedById: data.approvedById,
    },
  });
  if (updated.count === 0) throw new EventNotCancellableError();
  return prisma.event.findUniqueOrThrow({ where: { id }, select: { id: true, name: true } });
}

// Thrown by deleteEvent when an event is not "clean" enough to remove. The
// action layer catches it and returns { ok: false, error } so the confirm
// dialog shows the reason instead of crashing.
export class EventNotCleanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventNotCleanError";
  }
}

// Only a financially "clean" event may be deleted. An event is clean when:
//   1. it has NO linked movements — a cobro (INGRESO), a pago to prestadores/
//      personal/proveedores (EGRESO), or a consumo payment all create Movement
//      rows; deleting the event would orphan that accounting and silently erase
//      the obligations its join rows back; and
//   2. its state is not EN_CURSO or CERRADO — an event being run or already
//      closed has live/locked consumos and is not a draft to throw away.
// Cancel (anular) the movements and/or move the event out of those states first.
// The Movement.event FK (onDelete: Restrict) enforces rule 1 at the DB level too.
const UNDELETABLE_STATES: readonly EventState[] = ["EN_CURSO", "CERRADO"];

export async function deleteEvent(id: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id } });
  if (UNDELETABLE_STATES.includes(event.state)) {
    throw new EventNotCleanError(
      "No se puede eliminar un evento en curso o cerrado. Suspéndelo o cambia su estado antes de eliminarlo.",
    );
  }
  const movementCount = await prisma.movement.count({ where: { eventId: id } });
  if (movementCount > 0) {
    throw new EventNotCleanError(
      "No se puede eliminar: el evento tiene movimientos financieros (cobros o pagos). Anula los movimientos antes de eliminarlo.",
    );
  }
  return prisma.event.delete({ where: { id } });
}

// The event price is never entered by hand — it is the subtotal derived from the
// event's service lines minus its complimentary (bonificado) lines. Providers and
// staff are venue costs and never raise the price, so they are excluded here.
// Call this after any change to an event's services or bonificados to keep the
// stored totalPrice in sync (it backs Cobrado/Saldo, payment state, and reports).
export async function recomputeEventTotalPrice(eventId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    const [services, bonificados] = await Promise.all([
      tx.eventService.findMany({ where: { eventId }, include: { service: true } }),
      tx.eventBonificado.findMany({ where: { eventId }, include: { service: true } }),
    ]);
    const { subtotal } = computeEventFinancials({ services, providers: [], bonificados, staff: [] });
    // A paid event whose price went up owes again (and the other way round).
    const newState = resolveStateAfterPriceChange(event.state, await cobradoOf(tx, eventId), subtotal);
    await tx.event.update({
      where: { id: eventId },
      data: { totalPrice: subtotal, ...(newState ? { state: newState } : {}) },
    });
    return subtotal;
  });
}

// First step of any transaction that derives an event's price or paid state:
// writing the row makes simultaneous ones wait, so each sees the other's result.
export async function lockEvent(tx: Prisma.TransactionClient, eventId: string) {
  return tx.event.update({ where: { id: eventId }, data: { updatedAt: new Date() } });
}

// Live cobros against the event price. kind: null leaves out consumption-bill
// payments — income, but never part of the price (it covers services only).
export async function cobradoOf(tx: Prisma.TransactionClient, eventId: string): Promise<number> {
  const { _sum } = await tx.movement.aggregate({
    where: { eventId, type: "INGRESO", kind: null, reversedAt: null },
    _sum: { amount: true },
  });
  return _sum.amount ?? 0;
}

export async function setEventState(id: string, state: EventState) {
  return prisma.event.update({ where: { id }, data: { state } });
}

// "Finalizar evento": EN_CURSO → CERRADO. The state check is part of the
// update, so two clicks (or two people) can't race past it. Pending hours,
// open consumos or an unpaid balance don't block it — they can be completed
// afterwards (the confirm dialog lists them).
export async function finalizeEvent(id: string) {
  const { count } = await prisma.event.updateMany({
    where: { id, state: FINALIZABLE_STATE },
    data: { state: FINALIZED_STATE },
  });
  if (count === 0) throw new Error("Solo un evento en curso puede finalizarse");
}

// Record an event payment (cobro): create the INGRESO movement and, when the
// collected total crosses a threshold, advance the event state — both in one
// transaction so a movement is never recorded without its state change (or
// vice versa). The new state is decided from the already-collected INGRESO
// total plus this payment (resolvePaidState — pure, never downgrades).
export async function registrarCobro(eventId: string, data: CobroValues) {
  return prisma.$transaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    const movement = await tx.movement.create({
      data: {
        accountId: data.accountId,
        type: "INGRESO",
        amount: data.amount,
        // Default a description so the movement isn't blank on the Movimientos list.
        description: data.description || `Cobro — ${event.name}`,
        date: data.date,
        eventId,
      },
    });
    const newState = resolvePaidState(event.state, await cobradoOf(tx, eventId), event.totalPrice);
    if (newState) await tx.event.update({ where: { id: eventId }, data: { state: newState } });
    return { movement, newState };
  });
}

// Focused reschedule used by calendar drag-and-drop: only moves the time range,
// leaving services/providers/financials untouched.
export async function rescheduleEvent(id: string, startAt: Date, endAt: Date) {
  return prisma.event.update({ where: { id }, data: { startAt, endAt } });
}

export async function listEventsInRange(start: Date, end: Date) {
  return prisma.event.findMany({
    where: { startAt: { gte: start, lte: end } },
    orderBy: { startAt: "asc" },
    // Enough to tell "falta registro de horas" (needsHoursRegistration).
    include: { staff: { select: { actualMinutes: true } } },
  });
}

// A confirmed booking occupies the venue; quotes and suspended events do not.
// Only these states block (and are blocked by) another event in the same slot.
export const BLOCKING_STATES: EventState[] = ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO", "CERRADO"];

export function isBlockingState(state: EventState): boolean {
  return BLOCKING_STATES.includes(state);
}

// Returns the first confirmed booking whose time range overlaps [startAt, endAt),
// or null. Half-open: touching edges don't conflict. `excludeId` skips self on edit.
export async function findBlockingOverlap(
  startAt: Date,
  endAt: Date,
  excludeId?: string,
) {
  return prisma.event.findFirst({
    where: {
      state: { in: BLOCKING_STATES },
      startAt: { lt: endAt },
      endAt: { gt: startAt },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    orderBy: { startAt: "asc" },
  });
}
