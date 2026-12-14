"use server";

import { revalidatePath } from "next/cache";
import {
  startConsumos,
  addConsumo,
  removeConsumo,
  closeConsumos,
  cobrarConsumosCliente,
  cobrarConsumosInvitado,
} from "@/lib/consumos/consumoService";
import {
  consumoInputSchema,
  consumoPagoSchema,
  consumoRemovalInputSchema,
  type ConsumoInput,
  type ConsumoPagoInput,
  type ConsumoRemovalInput,
} from "@/lib/consumos/schema";
import { requirePermission } from "@/lib/auth/session";
import { verifyApprovalCode, stampEventSupervisor, type Approver } from "@/lib/auth/approval";

type ActionResult = { ok: true } | { ok: false; error: string };
// Approval-gated operations also report WHO authorized, for the audit trail.
type ApprovedResult = { ok: true; approver: Approver } | { ok: false; error: string };

function fail(e: unknown, fallback: string): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error ? e.message : fallback };
}

function revalidateEvent(eventId: string) {
  revalidatePath(`/eventos/${eventId}`);
  revalidatePath(`/eventos/${eventId}/consumos`);
  revalidatePath("/eventos");
  revalidatePath("/calendario");
}

export async function startConsumosAction(eventId: string): Promise<ActionResult> {
  const user = await requirePermission("consumo.iniciar");
  try {
    await startConsumos(eventId);
    // Whoever starts the event is its supervisor from now on (one-time stamp).
    await stampEventSupervisor(eventId, user);
  } catch (e) {
    return fail(e, "No se pudo iniciar el evento");
  }
  revalidateEvent(eventId);
  return { ok: true };
}

export async function addConsumoAction(eventId: string, data: ConsumoInput): Promise<ActionResult> {
  await requirePermission("consumo.cargar");
  const parsed = consumoInputSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await addConsumo(eventId, parsed.data);
  } catch (e) {
    return fail(e, "No se pudo registrar el consumo");
  }
  revalidateEvent(eventId);
  revalidatePath("/insumos");
  return { ok: true };
}

export async function removeConsumoAction(
  eventId: string,
  consumoId: string,
  removal: ConsumoRemovalInput
): Promise<ApprovedResult> {
  const user = await requirePermission("consumo.anular");
  const parsed = consumoRemovalInputSchema.safeParse(removal);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  // Every void needs an approver's own code — the event's supervisor or any
  // other ADMIN/SUPERVISOR; rate-limited per approver server-side. Approving
  // does not change the event's supervisor.
  const approval = await verifyApprovalCode(parsed.data.approverId, parsed.data.code);
  if (!approval.ok) return { ok: false, error: approval.error };

  try {
    await removeConsumo(
      consumoId,
      { reason: parsed.data.reason, reasonText: parsed.data.reasonText },
      { actor: user, approver: approval.approver }
    );
  } catch (e) {
    return fail(e, "No se pudo anular el consumo");
  }
  revalidateEvent(eventId);
  revalidatePath("/insumos");
  return { ok: true, approver: approval.approver };
}

export async function closeConsumosAction(eventId: string): Promise<ActionResult> {
  await requirePermission("consumo.cerrar");
  try {
    await closeConsumos(eventId);
  } catch (e) {
    return fail(e, "No se pudieron cerrar los consumos");
  }
  revalidateEvent(eventId);
  return { ok: true };
}

export async function cobrarConsumosClienteAction(
  eventId: string,
  data: ConsumoPagoInput
): Promise<ActionResult> {
  await requirePermission("consumo.cobrarCliente");
  const parsed = consumoPagoSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await cobrarConsumosCliente(eventId, parsed.data);
  } catch (e) {
    return fail(e, "No se pudo registrar el pago");
  }
  revalidateEvent(eventId);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}

export async function cobrarConsumosInvitadoAction(
  eventId: string,
  payerLabel: string,
  data: ConsumoPagoInput
): Promise<ActionResult> {
  await requirePermission("consumo.cobrarInvitado");
  const parsed = consumoPagoSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!payerLabel.trim()) return { ok: false, error: "Invitado inválido" };
  try {
    await cobrarConsumosInvitado(eventId, payerLabel, parsed.data);
  } catch (e) {
    return fail(e, "No se pudo registrar el pago");
  }
  revalidateEvent(eventId);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true };
}
