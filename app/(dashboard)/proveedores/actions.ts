"use server";

import { revalidatePath } from "next/cache";
import { proveedorSchema, ProveedorFormValues } from "@/lib/proveedores/schema";
import { createProveedor, updateProveedor, deleteProveedor } from "@/lib/proveedores/proveedorService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createProveedorAction(data: ProveedorFormValues): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = proveedorSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createProveedor(parsed.data);
  revalidatePath("/proveedores");
  return { ok: true };
}

export async function updateProveedorAction(id: string, data: ProveedorFormValues): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = proveedorSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateProveedor(id, parsed.data);
  revalidatePath("/proveedores");
  return { ok: true };
}

export async function deleteProveedorAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("catalogo.eliminar", approval);
  if (!approved.ok) return approved;
  const deleted = await deleteProveedor(id);
  await recordAudit({
    action: "catalogo.eliminar",
    entityType: "proveedor",
    entityId: id,
    entityLabel: deleted.name,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/proveedores");
  return { ok: true };
}
