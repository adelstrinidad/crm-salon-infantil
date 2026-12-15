"use server";

import { movementLock, LOCKED_MOVEMENT_ERROR } from "@/lib/finanzas/movementLock";
import { revalidatePath } from "next/cache";
import { accountFormInputSchema, movementSchema } from "@/lib/finanzas/schema";
import type { AccountFormInput, MovementFormInput } from "@/lib/finanzas/schema";
import {
  createAccount, updateAccount, deleteAccount,
  createMovement, updateMovement, deleteMovement, getMovement,
} from "@/lib/finanzas/finanzasService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import { movementAuditLabel } from "@/lib/audit/labels";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createAccountAction(input: AccountFormInput): Promise<ActionResult> {
  await requirePermission("cuenta.gestionar");
  const parsed = accountFormInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createAccount(parsed.data);
  revalidatePath("/finanzas");
  return { ok: true };
}

export async function updateAccountAction(id: string, input: AccountFormInput): Promise<ActionResult> {
  await requirePermission("cuenta.gestionar");
  const parsed = accountFormInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateAccount(id, parsed.data);
  revalidatePath("/finanzas");
  return { ok: true };
}

export async function deleteAccountAction(id: string): Promise<ActionResult> {
  await requirePermission("cuenta.gestionar");
  await deleteAccount(id);
  revalidatePath("/finanzas");
  return { ok: true };
}

export async function createMovementAction(input: MovementFormInput): Promise<ActionResult> {
  await requirePermission("movimiento.crear");
  const parsed = movementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createMovement(parsed.data);
  revalidatePath("/finanzas");
  return { ok: true };
}

// Editing or deleting a movement rewrites the books, so it needs a
// supervisor's own code even for the ADMIN who asks.
export async function updateMovementAction(
  id: string,
  input: MovementFormInput,
  approval: ApprovalInput
): Promise<ActionResult> {
  const approved = await requireApprovedPermission("movimiento.editar", approval);
  if (!approved.ok) return approved;
  const parsed = movementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const before = await getMovement(id);
  if (movementLock(before).locked) return { ok: false, error: LOCKED_MOVEMENT_ERROR };
  const after = await updateMovement(id, parsed.data);
  await recordAudit({
    action: "movimiento.editar",
    entityType: "movimiento",
    entityId: id,
    entityLabel: movementAuditLabel(after),
    detail: `antes: ${movementAuditLabel(before)}`,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}

export async function deleteMovementAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("movimiento.eliminar", approval);
  if (!approved.ok) return approved;
  if (movementLock(await getMovement(id)).locked) return { ok: false, error: LOCKED_MOVEMENT_ERROR };
  const deleted = await deleteMovement(id);
  await recordAudit({
    action: "movimiento.eliminar",
    entityType: "movimiento",
    entityId: id,
    entityLabel: movementAuditLabel(deleted),
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}
