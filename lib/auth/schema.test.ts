import { describe, it, expect } from "vitest";
import {
  approvalCodeResetSchema,
  tokenResetSchema,
  requestResetSchema,
  changeApprovalCodeSchema,
  approvalCodeTokenSchema,
  approvalInputSchema,
  approvalContextSchema,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_APPROVAL_CODE_LENGTH,
  MAX_APPROVAL_CODE_LENGTH,
  MAX_EMAIL_LENGTH,
} from "./schema";

const valid = "unaClaveSegura1";
const short = "a".repeat(MIN_PASSWORD_LENGTH - 1);

describe("approvalCodeResetSchema", () => {
  it("requires the email of the account to unlock (several users now)", () => {
    const parsed = approvalCodeResetSchema.safeParse({
      email: "no-es-un-email",
      approvalCode: "codigo-de-prueba",
      password: valid,
      confirmPassword: valid,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["email"]);
  });

  it("accepts a code with matching passwords", () => {
    const parsed = approvalCodeResetSchema.safeParse({
      email: "dueno@salon.local",
      approvalCode: "codigo-de-prueba",
      password: valid,
      confirmPassword: valid,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects mismatched passwords on the confirm field", () => {
    const parsed = approvalCodeResetSchema.safeParse({
      email: "dueno@salon.local",
      approvalCode: "codigo-de-prueba",
      password: valid,
      confirmPassword: `${valid}x`,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["confirmPassword"]);
      expect(parsed.error.issues[0].message).toMatch(/no coinciden/i);
    }
  });

  it("rejects a password shorter than the minimum", () => {
    const parsed = approvalCodeResetSchema.safeParse({
      email: "dueno@salon.local",
      approvalCode: "codigo-de-prueba",
      password: short,
      confirmPassword: short,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].message).toMatch(new RegExp(`${MIN_PASSWORD_LENGTH}`));
    }
  });

  it("rejects an empty approval code", () => {
    const parsed = approvalCodeResetSchema.safeParse({
      email: "dueno@salon.local",
      approvalCode: "",
      password: valid,
      confirmPassword: valid,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("tokenResetSchema", () => {
  it("requires a token", () => {
    expect(
      tokenResetSchema.safeParse({ token: "", password: valid, confirmPassword: valid }).success
    ).toBe(false);
  });

  it("accepts a token with matching passwords", () => {
    expect(
      tokenResetSchema.safeParse({ token: "abc", password: valid, confirmPassword: valid }).success
    ).toBe(true);
  });
});

describe("changeApprovalCodeSchema (rotation)", () => {
  const code = "codigo-nuevo";

  it("accepts the current code plus a matching new one", () => {
    expect(
      changeApprovalCodeSchema(true).safeParse({ currentCode: "actual", code, confirmCode: code }).success
    ).toBe(true);
  });

  it("requires the current code — a session alone must not rotate it", () => {
    expect(
      changeApprovalCodeSchema(true).safeParse({ currentCode: "", code, confirmCode: code }).success
    ).toBe(false);
  });

  it("rejects codes that do not match, on the confirm field", () => {
    const parsed = changeApprovalCodeSchema(true).safeParse({
      currentCode: "actual",
      code,
      confirmCode: `${code}x`,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["confirmCode"]);
  });

  it("rejects a code shorter than the minimum", () => {
    const short = "a".repeat(MIN_APPROVAL_CODE_LENGTH - 1);
    expect(
      changeApprovalCodeSchema(true).safeParse({ currentCode: "actual", code: short, confirmCode: short })
        .success
    ).toBe(false);
  });
});

describe("changeApprovalCodeSchema (first-time set)", () => {
  const code = "codigo-nuevo";

  it("does not ask for a current code when the user has none yet", () => {
    expect(changeApprovalCodeSchema(false).safeParse({ code, confirmCode: code }).success).toBe(
      true
    );
  });

  it("still enforces the minimum length and the confirmation", () => {
    const short = "a".repeat(MIN_APPROVAL_CODE_LENGTH - 1);
    expect(
      changeApprovalCodeSchema(false).safeParse({ code: short, confirmCode: short }).success
    ).toBe(false);
    expect(
      changeApprovalCodeSchema(false).safeParse({ code, confirmCode: `${code}x` }).success
    ).toBe(false);
  });
});

describe("approvalCodeTokenSchema", () => {
  it("accepts a token with matching codes", () => {
    expect(
      approvalCodeTokenSchema.safeParse({ token: "abc", code: "codigo1", confirmCode: "codigo1" })
        .success
    ).toBe(true);
  });

  it("requires a token", () => {
    expect(
      approvalCodeTokenSchema.safeParse({ token: "", code: "codigo1", confirmCode: "codigo1" })
        .success
    ).toBe(false);
  });
});

describe("approvalInputSchema", () => {
  it("accepts an approver plus a code", () => {
    expect(approvalInputSchema.safeParse({ approverId: "u1", code: "x" }).success).toBe(true);
  });

  it("requires who authorizes", () => {
    const parsed = approvalInputSchema.safeParse({ approverId: "", code: "x" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].path).toEqual(["approverId"]);
  });

  it("requires the code and caps its length", () => {
    expect(approvalInputSchema.safeParse({ approverId: "u1", code: "" }).success).toBe(false);
    expect(
      approvalInputSchema.safeParse({
        approverId: "u1",
        code: "a".repeat(MAX_APPROVAL_CODE_LENGTH + 1),
      }).success
    ).toBe(false);
  });
});

describe("approvalContextSchema", () => {
  it("accepts an event context", () => {
    expect(approvalContextSchema.safeParse({ eventId: "e1" }).success).toBe(true);
  });

  it("accepts a reversal context", () => {
    expect(
      approvalContextSchema.safeParse({ reversal: { kind: "staff", id: "s1" } }).success
    ).toBe(true);
  });

  it("rejects an empty context", () => {
    expect(approvalContextSchema.safeParse({}).success).toBe(false);
  });
});

describe("requestResetSchema", () => {
  it.each(["admin@salon.local", "user+tag@example.com"])("accepts %s", (email) => {
    expect(requestResetSchema.safeParse({ email }).success).toBe(true);
  });

  it.each(["", "no-arroba", "a@b"])("rejects %s", (email) => {
    expect(requestResetSchema.safeParse({ email }).success).toBe(false);
  });
});

// Upper bounds keep an unauthenticated caller from making the server run scrypt
// over an arbitrarily long string.
describe("length caps", () => {
  it("accepts a password exactly at the cap", () => {
    const at = "a".repeat(MAX_PASSWORD_LENGTH);
    expect(
      tokenResetSchema.safeParse({ token: "abc", password: at, confirmPassword: at }).success
    ).toBe(true);
  });

  it("rejects a password one character over the cap", () => {
    const over = "a".repeat(MAX_PASSWORD_LENGTH + 1);
    const parsed = tokenResetSchema.safeParse({
      token: "abc",
      password: over,
      confirmPassword: over,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].message).toMatch(/no puede superar/i);
  });

  it("accepts an approval code exactly at the cap", () => {
    const at = "a".repeat(MAX_APPROVAL_CODE_LENGTH);
    expect(
      changeApprovalCodeSchema(true).safeParse({ currentCode: "actual", code: at, confirmCode: at }).success
    ).toBe(true);
  });

  it("rejects an approval code one character over the cap", () => {
    const over = "a".repeat(MAX_APPROVAL_CODE_LENGTH + 1);
    expect(
      changeApprovalCodeSchema(true).safeParse({ currentCode: "actual", code: over, confirmCode: over })
        .success
    ).toBe(false);
  });

  it("rejects an email over the RFC maximum", () => {
    const local = "a".repeat(MAX_EMAIL_LENGTH);
    expect(requestResetSchema.safeParse({ email: `${local}@salon.local` }).success).toBe(false);
  });
});
