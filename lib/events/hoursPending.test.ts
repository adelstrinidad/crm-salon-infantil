import { describe, it, expect } from "vitest";
import { needsHoursRegistration } from "./hoursPending";

const now = new Date("2026-06-10T12:00:00");
const past = new Date("2026-06-01T15:00:00");
const future = new Date("2026-07-01T15:00:00");
const missing = [{ actualMinutes: null }, { actualMinutes: 300 }];
const complete = [{ actualMinutes: 300 }];

describe("needsHoursRegistration", () => {
  it("flags a started or past event with an employee missing real hours", () => {
    expect(needsHoursRegistration({ state: "CERRADO", startAt: future, staff: missing }, now)).toBe(true);
    expect(needsHoursRegistration({ state: "EN_CURSO", startAt: future, staff: missing }, now)).toBe(true);
    expect(needsHoursRegistration({ state: "PAGADO", startAt: past, staff: missing }, now)).toBe(true);
  });

  it("leaves out upcoming bookings (nobody has worked yet)", () => {
    expect(needsHoursRegistration({ state: "RESERVADO", startAt: future, staff: missing }, now)).toBe(false);
  });

  it("leaves out quotes and suspended events", () => {
    expect(needsHoursRegistration({ state: "PRESUPUESTADO", startAt: past, staff: missing }, now)).toBe(false);
    expect(needsHoursRegistration({ state: "SUSPENDIDO", startAt: past, staff: missing }, now)).toBe(false);
  });

  it("is false once every employee has real hours, or with no staff", () => {
    expect(needsHoursRegistration({ state: "CERRADO", startAt: past, staff: complete }, now)).toBe(false);
    expect(needsHoursRegistration({ state: "CERRADO", startAt: past, staff: [] }, now)).toBe(false);
  });
});
