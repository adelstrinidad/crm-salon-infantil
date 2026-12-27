import { describe, it, expect } from "vitest";
import { pesosString, pesosIssue, isSignedPesos, MONEY_MESSAGES } from "./money";

function messageOf(schema: ReturnType<typeof pesosString>, value: string) {
  const r = schema.safeParse(value);
  return r.success ? null : r.error.issues[0].message;
}

describe("pesosString", () => {
  const optional = pesosString();
  const required = pesosString({ required: true });
  const positive = pesosString({ positive: true });

  it("accepts whole and 2-decimal amounts", () => {
    for (const v of ["0", "1500", "1500.5", "1500.50", " 12 "]) {
      expect(messageOf(optional, v)).toBeNull();
    }
  });

  it("treats empty as $0 unless required", () => {
    expect(messageOf(optional, "")).toBeNull();
    expect(messageOf(required, "")).toBe(MONEY_MESSAGES.required);
    expect(messageOf(positive, "  ")).toBe(MONEY_MESSAGES.required);
  });

  it("rejects negatives with a specific message", () => {
    expect(messageOf(optional, "-5")).toBe(MONEY_MESSAGES.negative);
  });

  it("rejects more than 2 decimals and non-numbers", () => {
    expect(messageOf(optional, "1.234")).toBe(MONEY_MESSAGES.invalid);
    expect(messageOf(optional, "abc")).toBe(MONEY_MESSAGES.invalid);
    expect(messageOf(optional, "1e3")).toBe(MONEY_MESSAGES.invalid);
  });

  it("rejects zero only when positive", () => {
    expect(messageOf(required, "0")).toBeNull();
    expect(messageOf(positive, "0")).toBe(MONEY_MESSAGES.notPositive);
    expect(messageOf(positive, "0.00")).toBe(MONEY_MESSAGES.notPositive);
    expect(messageOf(positive, "0.01")).toBeNull();
  });
});

describe("isSignedPesos", () => {
  it("accepts signed amounts up to 2 decimals", () => {
    expect(isSignedPesos("-10.5")).toBe(true);
    expect(isSignedPesos("10")).toBe(true);
    expect(isSignedPesos("--1")).toBe(false);
    expect(isSignedPesos("1.234")).toBe(false);
  });
});

describe("pesosIssue", () => {
  it("returns the message, or null when valid", () => {
    expect(pesosIssue("1234.50", { positive: true })).toBeNull();
    // Typed as "a thousand" but a number input reads 1 peso and a bit.
    expect(pesosIssue("1.234", { positive: true })).toBe(MONEY_MESSAGES.invalid);
    expect(pesosIssue("0", { positive: true })).toBe(MONEY_MESSAGES.notPositive);
    expect(pesosIssue("", { required: true })).toBe(MONEY_MESSAGES.required);
    expect(pesosIssue("0", { required: true })).toBeNull();
  });
});
