import { describe, it, expect } from "vitest";
import { createUserSchema, updateUserSchema, setUserPasswordSchema, MAX_USER_NAME_LENGTH } from "./schema";

const pwd = "unaClaveSegura1";
const validCreate = {
  name: "Ana Torres",
  email: "ana@salon.local",
  role: "SUPERVISOR",
  password: pwd,
  confirmPassword: pwd,
};

describe("createUserSchema", () => {
  it("accepts a complete user", () => {
    expect(createUserSchema.safeParse(validCreate).success).toBe(true);
  });

  it("trims the name and email", () => {
    const parsed = createUserSchema.parse({ ...validCreate, name: "  Ana  ", email: " ana@salon.local " });
    expect(parsed.name).toBe("Ana");
    expect(parsed.email).toBe("ana@salon.local");
  });

  it("rejects a blank name", () => {
    const parsed = createUserSchema.safeParse({ ...validCreate, name: "   " });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["name"]);
  });

  it("rejects a name over the cap", () => {
    const name = "a".repeat(MAX_USER_NAME_LENGTH + 1);
    expect(createUserSchema.safeParse({ ...validCreate, name }).success).toBe(false);
  });

  it("rejects an unknown role", () => {
    const parsed = createUserSchema.safeParse({ ...validCreate, role: "ROOT" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["role"]);
  });

  it("rejects mismatched passwords on the confirm field", () => {
    const parsed = createUserSchema.safeParse({ ...validCreate, confirmPassword: `${pwd}x` });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["confirmPassword"]);
  });
});

describe("updateUserSchema", () => {
  it("accepts name, email, role and active", () => {
    const parsed = updateUserSchema.safeParse({
      name: "Ana",
      email: "ana@salon.local",
      role: "PERSONAL",
      active: false,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an invalid email", () => {
    const parsed = updateUserSchema.safeParse({ name: "Ana", email: "ana", role: "PERSONAL", active: true });
    expect(parsed.success).toBe(false);
  });
});

describe("setUserPasswordSchema", () => {
  it("rejects a short password", () => {
    expect(setUserPasswordSchema.safeParse({ password: "corta", confirmPassword: "corta" }).success).toBe(false);
  });
});
