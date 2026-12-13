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
import {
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
  await requireRole("ADMIN");
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await createUser(parsed.data);
  } catch (error) {
    return refusal(error);
  }
  revalidatePath("/usuarios");
  return { ok: true };
}

export async function updateUserAction(id: string, input: UpdateUserInput): Promise<ActionResult> {
  const actor = await requireRole("ADMIN");
  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await updateUser(actor.id, id, parsed.data);
  } catch (error) {
    return refusal(error);
  }
  revalidatePath("/usuarios");
  return { ok: true };
}

export async function setUserPasswordAction(
  id: string,
  input: SetUserPasswordInput
): Promise<ActionResult> {
  await requireRole("ADMIN");
  const parsed = setUserPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await adminSetUserPassword(id, parsed.data.password);
  } catch (error) {
    return refusal(error);
  }
  return { ok: true };
}
