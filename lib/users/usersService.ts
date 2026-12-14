// User administration (the /usuarios screen). Login, sessions and password
// recovery live in lib/auth; this module is the ADMIN's view of the roster.
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { EmailTakenError, setUserEmail, setUserPassword } from "@/lib/auth/userService";
import { checkUserChange } from "./guards";
import type { CreateUserValues, UpdateUserValues } from "./schema";

// Never hand the password hash to callers that render lists or forms.
const publicFields = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  createdAt: true,
} as const;

export type UserSummary = Awaited<ReturnType<typeof listUsers>>[number];

export class UserChangeRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserChangeRefusedError";
  }
}

// Active users first, then by name — the people working today are on top.
export function listUsers() {
  return prisma.user.findMany({
    select: publicFields,
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
}

export function getUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: publicFields });
}

export async function createUser(data: CreateUserValues) {
  const taken = await prisma.user.findUnique({ where: { email: data.email } });
  if (taken) throw new EmailTakenError(data.email);

  return prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      role: data.role,
      passwordHash: await hashPassword(data.password),
      // The admin chose it — the new user replaces it on first login.
      mustChangePassword: true,
    },
    select: publicFields,
  });
}

// `actorId` is the admin making the change: the lockout guards need to know
// whether they are editing themselves.
export async function updateUser(actorId: string, id: string, data: UpdateUserValues) {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new UserChangeRefusedError("El usuario no existe.");

  const activeAdminCount = await prisma.user.count({ where: { role: "ADMIN", active: true } });
  const refusal = checkUserChange({
    actorId,
    target,
    next: { role: data.role, active: data.active },
    activeAdminCount,
  });
  if (refusal) throw new UserChangeRefusedError(refusal);

  // Email goes through setUserEmail so outstanding reset links for the old
  // address die with it.
  if (data.email !== target.email) await setUserEmail(id, data.email);

  return prisma.user.update({
    where: { id },
    data: { name: data.name, role: data.role, active: data.active },
    select: publicFields,
  });
}

// An admin choosing someone else's password. setUserPassword also kills the
// user's pending reset links.
export async function adminSetUserPassword(id: string, password: string): Promise<void> {
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  if (!target) throw new UserChangeRefusedError("El usuario no existe.");
  await setUserPassword(id, password, { chosenByOwner: false });
}
