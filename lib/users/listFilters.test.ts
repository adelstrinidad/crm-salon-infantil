import { describe, it, expect } from "vitest";
import { parseUserSort, parseUserFilters } from "./listFilters";

describe("parseUserSort", () => {
  it("accepts a whitelisted field and direction", () => {
    expect(parseUserSort("createdAt:desc")).toEqual({ field: "createdAt", dir: "desc" });
  });

  it.each([undefined, "", "passwordHash:asc", "name;drop"])("falls back to name A→Z for %p", (value) => {
    expect(parseUserSort(value)).toEqual({ field: "name", dir: "asc" });
  });
});

describe("parseUserFilters", () => {
  it("maps role and status", () => {
    expect(parseUserFilters({ rol: "SUPERVISOR", estado: "inactivos" })).toEqual({
      role: "SUPERVISOR",
      active: false,
    });
    expect(parseUserFilters({ estado: "activos" })).toEqual({ active: true });
  });

  it("ignores unknown values", () => {
    expect(parseUserFilters({ rol: "ROOT", estado: "todos" })).toEqual({});
  });
});
