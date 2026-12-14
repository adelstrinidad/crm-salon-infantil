"use server";

import { revalidatePath } from "next/cache";
import { clientFormSchema, type ClientFormInput } from "@/lib/clients/schema";
import { createClient, updateClient, deleteClient } from "@/lib/clients/clientService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { recordAudit } from "@/lib/audit/auditLog";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createClientAction(input: ClientFormInput): Promise<ActionResult> {
  await requirePermission("cliente.editar");
  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createClient(parsed.data);
  revalidatePath("/clientes");
  return { ok: true };
}

export async function quickCreateClientAction(
  input: ClientFormInput,
): Promise<{ ok: true; client: { id: string; name: string } } | { ok: false; error: string }> {
  await requirePermission("cliente.editar");
  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const client = await createClient(parsed.data);
  revalidatePath("/clientes");
  return { ok: true, client: { id: client.id, name: client.name } };
}

export async function updateClientAction(id: string, input: ClientFormInput): Promise<ActionResult> {
  await requirePermission("cliente.editar");
  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateClient(id, parsed.data);
  revalidatePath("/clientes");
  return { ok: true };
}

export async function deleteClientAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("cliente.eliminar", approval);
  if (!approved.ok) return approved;
  const deleted = await deleteClient(id);
  await recordAudit({
    action: "cliente.eliminar",
    entityType: "cliente",
    entityId: id,
    entityLabel: deleted.name,
    actors: { actor: approved.user, approver: approved.approver },
  });
  revalidatePath("/clientes");
  return { ok: true };
}
