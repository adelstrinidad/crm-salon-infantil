"use server";

import { revalidatePath } from "next/cache";
import { staffSchema } from "@/lib/staff/schema";
import type { StaffFormInput } from "@/lib/staff/schema";
import { createStaff, updateStaff, deleteStaff } from "@/lib/staff/staffService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createStaffAction(formInput: StaffFormInput): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = staffSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createStaff(parsed.data);
  revalidatePath("/personal");
  return { ok: true };
}

export async function updateStaffAction(
  id: string,
  formInput: StaffFormInput
): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = staffSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateStaff(id, parsed.data);
  revalidatePath("/personal");
  return { ok: true };
}

export async function deleteStaffAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("catalogo.eliminar", approval);
  if (!approved.ok) return approved;
  const deleted = await deleteStaff(id);
  await recordAudit({
    action: "catalogo.eliminar",
    entityType: "personal",
    entityId: id,
    entityLabel: deleted.name,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/personal");
  return { ok: true };
}
