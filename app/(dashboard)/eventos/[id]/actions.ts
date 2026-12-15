"use server";

import { revalidatePath } from "next/cache";
import { registrarCobro } from "@/lib/events/eventService";
import { cobroSchema, type CobroInput } from "@/lib/events/schema";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import { reverseCobro } from "@/lib/finanzas/cobroReversal";
import { cobroReversalSchema } from "@/lib/pagos/schema";
import type { ApprovalInput } from "@/lib/auth/schema";

export async function registrarCobroAction(
  eventId: string,
  data: CobroInput
): Promise<{ ok: boolean; error?: string }> {
  await requirePermission("cobro.registrar");

  const parsed = cobroSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }

  await registrarCobro(eventId, parsed.data);

  revalidatePath(`/eventos/${eventId}`);
  revalidatePath("/eventos");
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}

// "Anular cobro": undo a cobro of the event or of its consumos bill. Needs an
// approver's code; the amount is the original movement's, read server-side.
export async function anularCobroAction(
  input: { movementId: string; reason: string; reasonText?: string } & ApprovalInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const approved = await requireApprovedPermission("cobro.anular", input);
  if (!approved.ok) return approved;

  const parsed = cobroReversalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const { movementId, reason, reasonText } = parsed.data;

  const result = await reverseCobro(
    movementId,
    { reason, reasonText },
    { actor: approved.user, approver: approved.approver }
  );
  if (!result.ok) return result;

  if (result.eventId) {
    revalidatePath(`/eventos/${result.eventId}`);
    revalidatePath(`/eventos/${result.eventId}/consumos`);
  }
  revalidatePath("/eventos");
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}
