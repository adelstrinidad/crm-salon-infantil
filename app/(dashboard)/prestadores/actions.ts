"use server";

import { revalidatePath } from "next/cache";
import { providerSchema } from "@/lib/providers/schema";
import type { ProviderFormInput } from "@/lib/providers/schema";
import { createProvider, updateProvider, deleteProvider } from "@/lib/providers/providerService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createProviderAction(formInput: ProviderFormInput): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = providerSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createProvider(parsed.data);
  revalidatePath("/prestadores");
  return { ok: true };
}

export async function updateProviderAction(
  id: string,
  formInput: ProviderFormInput
): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = providerSchema.safeParse(formInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateProvider(id, parsed.data);
  revalidatePath("/prestadores");
  return { ok: true };
}

export async function deleteProviderAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("catalogo.eliminar", approval);
  if (!approved.ok) return approved;
  const deleted = await deleteProvider(id);
  await recordAudit({
    action: "catalogo.eliminar",
    entityType: "prestador",
    entityId: id,
    entityLabel: deleted.name,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/prestadores");
  return { ok: true };
}
