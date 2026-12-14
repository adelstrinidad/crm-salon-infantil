"use server";

import { revalidatePath } from "next/cache";
import { serviceSchema } from "@/lib/services/schema";
import type { ServiceFormInput } from "@/lib/services/schema";
import { createService, updateService, deleteService } from "@/lib/services/serviceService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createServiceAction(formInput: ServiceFormInput): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = serviceSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createService(parsed.data);
  revalidatePath("/servicios");
  return { ok: true };
}

export async function updateServiceAction(
  id: string,
  formInput: ServiceFormInput
): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = serviceSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateService(id, parsed.data);
  revalidatePath("/servicios");
  return { ok: true };
}

export async function deleteServiceAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("catalogo.eliminar", approval);
  if (!approved.ok) return approved;
  const deleted = await deleteService(id);
  await recordAudit({
    action: "catalogo.eliminar",
    entityType: "servicio",
    entityId: id,
    entityLabel: deleted.name,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/servicios");
  return { ok: true };
}
