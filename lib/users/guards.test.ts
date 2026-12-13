import { describe, it, expect } from "vitest";
import { checkUserChange, SELF_LOCKOUT_ERROR, LAST_ADMIN_ERROR, type UserChange } from "./guards";

const admin = { id: "a1", role: "ADMIN" as const, active: true };

function change(overrides: Partial<UserChange>): UserChange {
  return {
    actorId: "a1",
    target: admin,
    next: { role: "ADMIN", active: true },
    activeAdminCount: 2,
    ...overrides,
  };
}

describe("checkUserChange", () => {
  it("allows editing yourself without losing ADMIN", () => {
    expect(checkUserChange(change({}))).toBeNull();
  });

  it("refuses demoting yourself", () => {
    expect(checkUserChange(change({ next: { role: "SUPERVISOR", active: true } }))).toBe(
      SELF_LOCKOUT_ERROR
    );
  });

  it("refuses deactivating yourself", () => {
    expect(checkUserChange(change({ next: { role: "ADMIN", active: false } }))).toBe(
      SELF_LOCKOUT_ERROR
    );
  });

  it("allows demoting another admin while one remains", () => {
    const result = checkUserChange(
      change({ actorId: "a2", next: { role: "PERSONAL", active: true }, activeAdminCount: 2 })
    );
    expect(result).toBeNull();
  });

  it("refuses removing the last active admin", () => {
    const result = checkUserChange(
      change({ actorId: "a2", next: { role: "ADMIN", active: false }, activeAdminCount: 1 })
    );
    expect(result).toBe(LAST_ADMIN_ERROR);
  });

  it("ignores the admin count for non-admin targets", () => {
    const target = { id: "p1", role: "PERSONAL" as const, active: true };
    const result = checkUserChange(
      change({ target, next: { role: "PERSONAL", active: false }, activeAdminCount: 1 })
    );
    expect(result).toBeNull();
  });

  it("allows promoting someone to ADMIN", () => {
    const target = { id: "s1", role: "SUPERVISOR" as const, active: true };
    expect(checkUserChange(change({ target, activeAdminCount: 1 }))).toBeNull();
  });

  it("allows reactivating an inactive admin", () => {
    const target = { id: "a3", role: "ADMIN" as const, active: false };
    expect(checkUserChange(change({ target, activeAdminCount: 1 }))).toBeNull();
  });
});
