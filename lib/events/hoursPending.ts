// "Falta registro de horas" as a to-do: an event that already started (or
// finished) and still has an employee without real hours logged. Future
// bookings always lack real hours — nobody has worked yet — so they are left
// out of the filter and the calendar marker, which would otherwise flag every
// upcoming event. Quotes and suspended events never get worked.
import type { EventState } from "./schema";

export const HOURS_STATES: readonly EventState[] = ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO", "CERRADO"];
export const STARTED_STATES: readonly EventState[] = ["EN_CURSO", "CERRADO"];

export function needsHoursRegistration(
  event: { state: EventState; startAt: Date; staff: readonly { actualMinutes: number | null }[] },
  now: Date,
): boolean {
  if (!HOURS_STATES.includes(event.state)) return false;
  const started = STARTED_STATES.includes(event.state) || event.startAt <= now;
  return started && event.staff.some((s) => s.actualMinutes == null);
}
