import { VENUE_TIME_ZONE } from "@/lib/dates";

// Runs once per server instance, before any request. Hosts usually run in UTC;
// form times, day ranges and printed dates are all meant in venue time.
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") process.env.TZ = VENUE_TIME_ZONE;
}
