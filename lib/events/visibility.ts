// Which events each role may list and open. Pure (no Prisma) so pages, the
// list query and tests share one definition.
//
// - "all"      — the owner: every event.
// - "operable" — the supervisor: confirmed events (reserved, with a deposit,
//                paid or running) that have not ended before today. Those are
//                the ones they may start and charge consumos on.
// - "today"    — floor staff: events that overlap today, plus any event
//                already running (started early, or still open).
import type { UserRole } from "@/lib/auth/roles";
import { canRole } from "@/lib/auth/permissions";
import type { EventState } from "./schema";
import { dayBounds } from "./today";

export type EventScope = "all" | "operable" | "today";

export const OPERABLE_STATES: readonly EventState[] = ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO"];

export function eventScopeFor(role: UserRole): EventScope {
  if (canRole(role, "ver.todosLosEventos")) return "all";
  if (canRole(role, "ver.proximosEventos")) return "operable";
  return "today";
}

// The scope as plain constraints, for the list query to translate.
export type ScopeConstraints = {
  // Overlaps this window…
  activeDuring?: { start: Date; end: Date };
  // …or is running right now (EN_CURSO), whatever its dates.
  orRunning?: boolean;
  // Ends at or after this instant.
  endsFrom?: Date;
  states?: readonly EventState[];
};

export function scopeConstraints(scope: EventScope, now: Date): ScopeConstraints {
  const today = dayBounds(now);
  switch (scope) {
    case "all":
      return {};
    case "operable":
      return { endsFrom: today.start, states: OPERABLE_STATES };
    case "today":
      return { activeDuring: today, orRunning: true };
  }
}

export function canSeeEvent(
  scope: EventScope,
  event: { state: EventState; startAt: Date; endAt: Date },
  now: Date,
): boolean {
  const c = scopeConstraints(scope, now);
  if (c.states && !c.states.includes(event.state)) return false;
  if (c.endsFrom && event.endAt < c.endsFrom) return false;
  if (c.activeDuring) {
    const overlaps = event.startAt <= c.activeDuring.end && event.endAt >= c.activeDuring.start;
    if (!overlaps && !(c.orRunning && event.state === "EN_CURSO")) return false;
  }
  return true;
}
