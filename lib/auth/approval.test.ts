import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import {
  checkApprovalCode,
  pickDefaultApprover,
  canHoldApprovalCode,
  APPROVAL_INVALID_ERROR,
  type ApproverCandidate,
} from "./approval";
import { hashPassword } from "./password";
import { __resetAll, RATE_LIMIT } from "./rateLimit";

// The pure half of verifyApprovalCode: eligibility, comparison and the
// per-approver rate limit, with the user row passed in. The DB lookup and the
// env bootstrap are covered in tests/integration/approvalCode.test.ts.
let ana: ApproverCandidate;
let bruno: ApproverCandidate;

beforeAll(async () => {
  ana = {
    id: "ana",
    name: "Ana",
    role: "SUPERVISOR",
    active: true,
    approvalCodeHash: await hashPassword("codigo-ana"),
  };
  bruno = {
    id: "bruno",
    name: "Bruno",
    role: "ADMIN",
    active: true,
    approvalCodeHash: await hashPassword("codigo-bruno"),
  };
});

beforeEach(() => __resetAll());

describe("checkApprovalCode", () => {
  it("accepts the approver's own code and reports who approved", async () => {
    expect(await checkApprovalCode("ana", "codigo-ana", ana)).toEqual({
      ok: true,
      approver: { id: "ana", name: "Ana" },
    });
  });

  it("rejects someone else's code with the generic message", async () => {
    const result = await checkApprovalCode("ana", "codigo-bruno", ana);
    expect(result).toMatchObject({ ok: false, reason: "invalid", error: APPROVAL_INVALID_ERROR });
  });

  it.each([
    ["an unknown user", null],
    ["a user with no code", { approvalCodeHash: null }],
    ["an inactive approver", { active: false }],
    ["a PERSONAL user, even with a stale code", { role: "PERSONAL" as const }],
  ])("refuses %s the same way as a wrong code", async (_label, override) => {
    const candidate = override === null ? null : { ...ana, ...override };
    const result = await checkApprovalCode("ana", "codigo-ana", candidate);
    expect(result).toMatchObject({ ok: false, reason: "invalid", error: APPROVAL_INVALID_ERROR });
  });

  it("rate-limits per approver: one user's fumbles do not block another", async () => {
    for (let i = 0; i < RATE_LIMIT.MAX_ATTEMPTS; i++) {
      await checkApprovalCode("ana", "malo", ana);
    }
    const blocked = await checkApprovalCode("ana", "codigo-ana", ana);
    expect(blocked).toMatchObject({ ok: false, reason: "rate-limited" });
    if (!blocked.ok) expect(blocked.error).toMatch(/Demasiados intentos/);

    expect(await checkApprovalCode("bruno", "codigo-bruno", bruno)).toMatchObject({ ok: true });
  });

  it("a success clears that approver's failures", async () => {
    for (let i = 0; i < RATE_LIMIT.MAX_ATTEMPTS - 1; i++) {
      await checkApprovalCode("ana", "malo", ana);
    }
    expect((await checkApprovalCode("ana", "codigo-ana", ana)).ok).toBe(true);
    // Back to a full budget: MAX-1 more failures still leave the right code working.
    for (let i = 0; i < RATE_LIMIT.MAX_ATTEMPTS - 1; i++) {
      await checkApprovalCode("ana", "malo", ana);
    }
    expect((await checkApprovalCode("ana", "codigo-ana", ana)).ok).toBe(true);
  });
});

describe("pickDefaultApprover", () => {
  const ids = ["ana", "bruno"];

  it("prefers the event's supervisor", () => {
    expect(pickDefaultApprover(ids, "ana", "bruno")).toBe("ana");
  });

  it("falls back to the current user when the event has no (eligible) supervisor", () => {
    expect(pickDefaultApprover(ids, null, "bruno")).toBe("bruno");
    expect(pickDefaultApprover(ids, "ex-supervisor", "bruno")).toBe("bruno");
  });

  it("leaves it empty when neither can approve", () => {
    expect(pickDefaultApprover(ids, null, "personal")).toBe("");
  });
});

describe("canHoldApprovalCode", () => {
  it("is only for ADMIN and SUPERVISOR", () => {
    expect(canHoldApprovalCode("ADMIN")).toBe(true);
    expect(canHoldApprovalCode("SUPERVISOR")).toBe(true);
    expect(canHoldApprovalCode("PERSONAL")).toBe(false);
  });
});
