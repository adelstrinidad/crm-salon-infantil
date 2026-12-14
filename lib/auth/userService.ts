// Credentials live in the User table so they can be rotated from the UI
// (reset by manager code, reset by emailed link, /usuarios).
//
// Bootstrap: ADMIN_EMAIL + ADMIN_PASSWORD_HASH stay in .env as the *initial*
// source only. On a database with no User row, `ensureAdminUser()` materializes
// the first ADMIN from them; after that the DB is the single source of truth
// and the env hash is ignored (so a rotated password cannot be undone by a
// stale .env).
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "./password";

import type { UserRole } from "./roles";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
};

// Display name for the account created from .env, editable later in /usuarios.
export const BOOTSTRAP_ADMIN_NAME = "Administrador";

// A throwaway hash used when the email does not match any user, so a failed
// login costs the same scrypt work as a successful one and response time does
// not reveal whether the email exists.
let dummyHashPromise: Promise<string> | null = null;
function dummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("no-such-user-placeholder");
  return dummyHashPromise;
}

export async function ensureAdminUser(): Promise<AuthUser | null> {
  const existing = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) return existing;

  const email = process.env.ADMIN_EMAIL;
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  if (!email || !passwordHash) return null;

  // The bootstrap password lives in a deploy config someone else may read,
  // so the owner must replace it on first login.
  return prisma.user.create({
    data: { email, passwordHash, name: BOOTSTRAP_ADMIN_NAME, role: "ADMIN", mustChangePassword: true },
  });
}

export async function findUserByEmail(email: string): Promise<AuthUser | null> {
  return prisma.user.findUnique({ where: { email } });
}

// The owner's account: the oldest ADMIN. Target of the shell scripts
// (reset-password, set-admin-email), which run with no session to say who.
export async function getPrimaryAdmin(): Promise<AuthUser | null> {
  await ensureAdminUser();
  return prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
}

// An inactive user is refused exactly like a wrong password — same message,
// same scrypt cost — so the login form does not reveal who was deactivated.
export async function verifyCredentials(email: string, password: string): Promise<AuthUser | null> {
  await ensureAdminUser();
  const user = await findUserByEmail(email);
  const stored = user?.passwordHash ?? (await dummyHash());
  const ok = await verifyPassword(password, stored);
  return ok && user?.active ? user : null;
}

// Last-resort password recovery, shared by scripts/reset-password.ts: set the
// owner's (oldest ADMIN's) password and make sure the account is active,
// creating it when the database has no ADMIN yet (a fresh install where the
// seed never ran). Returns which account was touched.
export class NoAdminEmailError extends Error {
  constructor() {
    super("No hay ninguna cuenta y no se indicó un email (ni ADMIN_EMAIL en .env)");
    this.name = "NoAdminEmailError";
  }
}

export async function resetAdminPassword(
  password: string,
  fallbackEmail?: string
): Promise<{ email: string; created: boolean }> {
  const existing = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    await setUserPassword(existing.id, password);
    if (!existing.active) {
      await prisma.user.update({ where: { id: existing.id }, data: { active: true } });
    }
    return { email: existing.email, created: false };
  }

  const email = fallbackEmail || process.env.ADMIN_EMAIL;
  if (!email) throw new NoAdminEmailError();

  const user = await prisma.user.create({
    data: {
      email,
      name: BOOTSTRAP_ADMIN_NAME,
      role: "ADMIN",
      passwordHash: await hashPassword(password),
    },
  });
  return { email: user.email, created: true };
}

// Change the login email. Outstanding reset links are dropped: a link issued
// for the old address must not keep working after the account moves.
export class EmailTakenError extends Error {
  constructor(email: string) {
    super(`Ya existe una cuenta con el email ${email}`);
    this.name = "EmailTakenError";
  }
}

export async function setUserEmail(userId: string, email: string): Promise<AuthUser> {
  const taken = await prisma.user.findUnique({ where: { email } });
  if (taken && taken.id !== userId) throw new EmailTakenError(email);

  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { email } }),
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
  ]);
  return updated;
}

// Rotate the password and invalidate every outstanding reset link for that
// user — a completed reset (by any route) must not leave a second live link.
// `chosenByOwner` is false when an admin sets someone else's password: that
// user must then pick their own on next login (mustChangePassword).
export async function setUserPassword(
  userId: string,
  newPassword: string,
  { chosenByOwner = true }: { chosenByOwner?: boolean } = {}
): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: !chosenByOwner },
    }),
    prisma.passwordResetToken.deleteMany({ where: { userId, purpose: "password" } }),
  ]);
}
