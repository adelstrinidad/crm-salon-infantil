import { describe, it, expect } from "vitest";
import { dayBounds } from "./today";

describe("dayBounds", () => {
  it("spans the local calendar day of the given instant", () => {
    const { start, end } = dayBounds(new Date(2026, 11, 14, 15, 30));
    expect(start).toEqual(new Date(2026, 11, 14, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 11, 14, 23, 59, 59, 999));
  });

  it("works right after midnight", () => {
    const { start } = dayBounds(new Date(2026, 11, 15, 0, 5));
    expect(start).toEqual(new Date(2026, 11, 15));
  });
});
