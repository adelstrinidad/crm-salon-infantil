import { describe, it, expect } from "vitest";
import { isUserRole, USER_ROLES, ROLE_LABELS } from "./roles";

describe("isUserRole", () => {
  it.each(USER_ROLES)("accepts %s", (role) => {
    expect(isUserRole(role)).toBe(true);
  });

  it.each(["admin", "ROOT", "", null, undefined, 1])("rejects %p", (value) => {
    expect(isUserRole(value)).toBe(false);
  });
});

describe("ROLE_LABELS", () => {
  it("has a Spanish label for every role", () => {
    for (const role of USER_ROLES) expect(ROLE_LABELS[role]).toBeTruthy();
  });
});
