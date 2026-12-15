// Personal approval codes: every ADMIN and SUPERVISOR has their own code that
// authorizes sensitive floor operations (voiding consumption lines, reversing
// payments). Any eligible approver can authorize with THEIR code — the event's
// supervisor is only the default choice — and the operation learns who approved
// (so the audit phase can persist it).
//
// Storage: User.approvalCodeHash (scrypt "salt:hash", the password scheme). The
// plaintext code is never persisted or logged.
//
// Bootstrap: MANAGER_CODE_HASH in .env used to seed the single shared code. It
// is still honoured once: while NO user holds a code, the oldest active ADMIN
// adopts it, so a fresh install (and the e2e suite) can authorize from day one.
// As soon as anyone holds a code the env var stops mattering, so a stale .env
// cannot resurrect a rotated code.
//
// Brute force: the in-memory limiter (5 failures / 15 min) is keyed PER
// APPROVER — someone fumbling their code three times must not block the rest of
// the shift. Every failure path costs one scrypt run (a dummy hash stands in
// when the user is unknown, inactive, not an approver or has no code) and
// returns the same message, so neither timing nor wording reveals who has a
// code.
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "./password";
import { checkRateLimit, recordFailure, reset } from "./rateLimit";
import { RESET_PURPOSE } from "./resetTokens";
import type { UserRole } from "./roles";

export const APPROVER_ROLES = ["ADMIN", "SUPERVISOR"] as const satisfies readonly UserRole[];

export function canHoldApprovalCode(role: UserRole): boolean {
  return (APPROVER_ROLES as readonly UserRole[]).includes(role);
}

export type Approver = { id: string; name: string };

export type ApprovalResult =
  | { ok: true; approver: Approver }
  | { ok: false; error: string; reason: "invalid" | "rate-limited" };

export const APPROVAL_INVALID_ERROR = "Supervisor o código incorrecto";
// The /recuperar "con código" route names the account by email instead.
export const CODE_RESET_INVALID_ERROR = "Email o código de aprobación incorrecto";

// What checkApprovalCode needs to know about the chosen approver.
export type ApproverCandidate = {
  id: string;
  name: string;
  role: UserRole;
  active: boolean;
  approvalCodeHash: string | null;
};

let dummyHashPromise: Promise<string> | null = null;
function dummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("no-approval-code-placeholder");
  return dummyHashPromise;
}

function rateKey(userId: string): string {
  return `approval-code:${userId}`;
}

// Verify `code` as the approval code of user `userId`.
export async function verifyApprovalCode(userId: string, code: string): Promise<ApprovalResult> {
  await ensureApprovalCodeBootstrap();
  const candidate = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, role: true, active: true, approvalCodeHash: true },
      })
    : null;
  return checkApprovalCode(userId, code, candidate);
}

// Split from the lookup so the rate-limit, eligibility and comparison logic is
// unit-testable without a database (see approval.test.ts).
export async function checkApprovalCode(
  userId: string,
  code: string,
  candidate: ApproverCandidate | null
): Promise<ApprovalResult> {
  const key = rateKey(userId);
  const limit = checkRateLimit(key);
  if (!limit.allowed) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60);
    return {
      ok: false,
      reason: "rate-limited",
      error: `Demasiados intentos. Probá de nuevo en ${minutes} min.`,
    };
  }

  const stored =
    candidate && candidate.active && canHoldApprovalCode(candidate.role)
      ? candidate.approvalCodeHash
      : null;
  // Always hash, even with nothing to compare against: see the header.
  const valid = await verifyPassword(code, stored ?? (await dummyHash()));
  if (!valid || !stored || !candidate) {
    recordFailure(key);
    return { ok: false, reason: "invalid", error: APPROVAL_INVALID_ERROR };
  }

  reset(key);
  return { ok: true, approver: { id: candidate.id, name: candidate.name } };
}

// Adopt MANAGER_CODE_HASH as the oldest active ADMIN's code while nobody holds
// a code yet. Idempotent and race-safe (the update only fills an empty column).
export async function ensureApprovalCodeBootstrap(): Promise<void> {
  const bootstrap = process.env.MANAGER_CODE_HASH;
  if (!bootstrap) return;

  const holder = await prisma.user.findFirst({
    where: { approvalCodeHash: { not: null } },
    select: { id: true },
  });
  if (holder) return;

  const owner = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!owner) return;

  await prisma.user.updateMany({
    where: { id: owner.id, approvalCodeHash: null },
    data: { approvalCodeHash: bootstrap },
  });
}

export async function hasApprovalCode(userId: string): Promise<boolean> {
  await ensureApprovalCodeBootstrap();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { approvalCodeHash: true },
  });
  return !!user?.approvalCodeHash;
}

export class ApprovalCodeNotAllowedError extends Error {
  constructor() {
    super("Solo administradores y supervisores tienen código de aprobación");
    this.name = "ApprovalCodeNotAllowedError";
  }
}

// Set (or replace) a user's own code. Any outstanding "forgot my code" link of
// that user dies with it: a link must not outlive the rotation it would do.
export async function setApprovalCode(userId: string, code: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, active: true },
  });
  if (!user || !user.active || !canHoldApprovalCode(user.role)) {
    throw new ApprovalCodeNotAllowedError();
  }

  // Let the env bootstrap land first: once this user holds a code the
  // bootstrap never runs again, and the owner would silently lose the code the
  // venue has been using.
  await ensureApprovalCodeBootstrap();

  const approvalCodeHash = await hashPassword(code);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { approvalCodeHash } }),
    prisma.passwordResetToken.deleteMany({
      where: { userId, purpose: RESET_PURPOSE.managerCode },
    }),
  ]);
}

// Who can authorize right now: active ADMIN/SUPERVISOR users holding a code.
export async function listApprovers(): Promise<Approver[]> {
  await ensureApprovalCodeBootstrap();
  return prisma.user.findMany({
    where: {
      active: true,
      role: { in: [...APPROVER_ROLES] },
      approvalCodeHash: { not: null },
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

// The dialog's preselected approver: the event's supervisor when they can
// approve; otherwise the current user when they can; otherwise nobody (the
// user must pick).
export function pickDefaultApprover(
  approverIds: readonly string[],
  eventSupervisorId: string | null,
  currentUserId: string
): string {
  if (eventSupervisorId && approverIds.includes(eventSupervisorId)) return eventSupervisorId;
  if (approverIds.includes(currentUserId)) return currentUserId;
  return "";
}

// The event a payable line belongs to, so a reversal from /pagos still
// preselects that event's supervisor. Purchases (compras) have no event.
async function reversalEventId(kind: string, id: string): Promise<string | null> {
  const select = { eventId: true } as const;
  const line =
    kind === "event-provider"
      ? await prisma.eventProvider.findUnique({ where: { id }, select })
      : kind === "service"
        ? await prisma.eventService.findUnique({ where: { id }, select })
        : kind === "staff"
          ? await prisma.eventStaff.findUnique({ where: { id }, select })
          : kind === "cobro"
            ? await prisma.movement.findUnique({ where: { id }, select })
            : null;
  return line?.eventId ?? null;
}

export type ApprovalOptions = { approvers: Approver[]; defaultApproverId: string };

export async function getApprovalOptions(
  currentUserId: string,
  context: { eventId: string } | { reversal: { kind: string; id: string } } | { general: true }
): Promise<ApprovalOptions> {
  const approvers = await listApprovers();
  const eventId =
    "eventId" in context
      ? context.eventId
      : "reversal" in context
        ? await reversalEventId(context.reversal.kind, context.reversal.id)
        : null;
  const event = eventId
    ? await prisma.event.findUnique({ where: { id: eventId }, select: { supervisorId: true } })
    : null;
  return {
    approvers,
    defaultApproverId: pickDefaultApprover(
      approvers.map((a) => a.id),
      event?.supervisorId ?? null,
      currentUserId
    ),
  };
}

// "Iniciar evento" puts the event in the charge of whoever started it — when
// they can approve. The `supervisorId: null` guard makes it a one-time stamp:
// it never changes afterwards, not even when another supervisor authorizes.
export async function stampEventSupervisor(
  eventId: string,
  user: { id: string; role: UserRole }
): Promise<void> {
  if (!canHoldApprovalCode(user.role)) return;
  await prisma.event.updateMany({
    where: { id: eventId, supervisorId: null },
    data: { supervisorId: user.id },
  });
}
