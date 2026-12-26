// The venue runs on Argentine time, whatever timezone the host uses.
export const VENUE_TIME_ZONE = "America/Argentina/Buenos_Aires";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Parse what a date or datetime-local input sends. `new Date("2026-06-10")` is
// UTC midnight, which is still June 9 in Argentina: the row would show, filter
// and report on the previous day. Noon keeps the chosen calendar day.
export function parseDateInput(value: string): Date {
  const m = DATE_ONLY.exec(value);
  if (!m) return new Date(value);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
}

// Local calendar day as YYYY-MM-DD, the value a date input expects.
export function toDateInput(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}
