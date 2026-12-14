"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { EmailTakenError } from "@/lib/auth/userService";
import {
  createUserSchema,
  updateUserSchema,
  setUserPasswordSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type SetUserPasswordInput,
} from "@/lib/users/schema";
import { recordAudit } from "@/lib/audit/auditLog";
import { userChangeDetail } from "@/lib/audit/labels";
import { ROLE_LABELS } from "@/lib/auth/roles";
import {
  getUser,
  createUser,
  updateUser,
  adminSetUserPassword,
  UserChangeRefusedError,
} from "@/lib/users/usersService";

type ActionResult = { ok: true } | { ok: false; error: string };

// Known business refusals become form errors; anything else is a bug and
// should reach the error boundary.
function refusal(error: unknown): ActionResult {
  if (error instanceof EmailTakenError || error instanceof UserChangeRefusedError) {
    return { ok: false, error: error.message };
  }
  throw error;
}

export async function createUserAction(input: CreateUserInput): Promise<ActionResult> {
  const actor = await requireRole("ADMIN");
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  let created;
  try {
    created = await createUser(parsed.data);
  } catch (error) {
    return refusal(error);
  }
  await recordAudit({
    action: "usuario.crear",
    entityType: "usuario",
    entityId: created.id,
    entityLabel: `${created.name} (${created.email})`,
    detail: ROLE_LABELS[created.role],
    actors: { actor, approver: null },
  });
  revalidatePath("/usuarios");
  return { ok: true };
}

export async function updateUserAction(id: string, input: UpdateUserInput): Promise<ActionResult> {
  const actor = await requireRole("ADMIN");
  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const before = await getUser(id);
  let after;
  try {
    after = await updateUser(actor.id, id, parsed.data);
  } catch (error) {
    return refusal(error);
  }
  // Only role, activation and email changes are worth an audit line.
  const detail = before ? userChangeDetail(before, after) : null;
  if (detail) {
    await recordAudit({
      action: "usuario.editar",
      entityType: "usuario",
      entityId: id,
      entityLabel: `${after.name} (${after.email})`,
      detail,
      actors: { actor, approver: null },
    });
  }
  revalidatePath("/usuarios");
  return { ok: true };
}

export async function setUserPasswordAction(
  id: string,
  input: SetUserPasswordInput
): Promise<ActionResult> {
  const actor = await requireRole("ADMIN");
  const parsed = setUserPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await adminSetUserPassword(id, parsed.data.password);
  } catch (error) {
    return refusal(error);
  }
  const target = await getUser(id);
  await recordAudit({
    action: "usuario.password",
    entityType: "usuario",
    entityId: id,
    entityLabel: target ? `${target.name} (${target.email})` : id,
    actors: { actor, approver: null },
  });
  return { ok: true };
}
