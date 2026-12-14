// "Today" as a local-time window [00:00, 23:59:59.999], for the floor staff's
// event list. An event belongs to today when it overlaps the window, so one
// that started last night and runs past midnight still shows.
export function dayBounds(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { start, end };
}
