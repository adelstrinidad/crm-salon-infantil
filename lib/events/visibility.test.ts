import { describe, it, expect } from "vitest";
import { canSeeEvent, eventScopeFor } from "./visibility";
import type { EventState } from "./schema";

const now = new Date(2026, 11, 14, 12, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0);
const event = (state: EventState, day: number, startHour = 15, endHour = 19) => ({
  state,
  startAt: at(day, startHour),
  endAt: at(day, endHour),
});

describe("eventScopeFor", () => {
  it("maps each role to its scope", () => {
    expect(eventScopeFor("ADMIN")).toBe("all");
    expect(eventScopeFor("SUPERVISOR")).toBe("operable");
    expect(eventScopeFor("PERSONAL")).toBe("today");
  });
});

describe("canSeeEvent", () => {
  it("all: sees quotes and past events", () => {
    expect(canSeeEvent("all", event("PRESUPUESTADO", 1), now)).toBe(true);
    expect(canSeeEvent("all", event("CERRADO", 1), now)).toBe(true);
  });

  it("operable: confirmed events from today on", () => {
    for (const state of ["RESERVADO", "SENADO", "PAGADO", "EN_CURSO"] as const) {
      expect(canSeeEvent("operable", event(state, 20), now)).toBe(true);
    }
    // Earlier today still counts: it has not ended before today.
    expect(canSeeEvent("operable", event("PAGADO", 14, 8, 10), now)).toBe(true);
  });

  it("operable: not quotes, closed, suspended or ended before today", () => {
    expect(canSeeEvent("operable", event("PRESUPUESTADO", 20), now)).toBe(false);
    expect(canSeeEvent("operable", event("CERRADO", 14), now)).toBe(false);
    expect(canSeeEvent("operable", event("SUSPENDIDO", 20), now)).toBe(false);
    expect(canSeeEvent("operable", event("PAGADO", 13), now)).toBe(false);
  });

  it("today: only events overlapping today, whatever their state", () => {
    expect(canSeeEvent("today", event("PAGADO", 14), now)).toBe(true);
    expect(canSeeEvent("today", { state: "EN_CURSO", startAt: at(13, 22), endAt: at(14, 2) }, now)).toBe(true);
    expect(canSeeEvent("today", event("PAGADO", 15), now)).toBe(false);
    expect(canSeeEvent("today", event("PAGADO", 13), now)).toBe(false);
  });

  it("today: also a running event, whatever its dates", () => {
    expect(canSeeEvent("today", event("EN_CURSO", 20), now)).toBe(true);
  });
});
