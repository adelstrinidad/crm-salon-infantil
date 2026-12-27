"use server";

import { revalidatePath } from "next/cache";
import {
  addProviderToEvent,
  removeProviderFromEvent,
  setProviderCost,
} from "@/lib/events/eventProviderLines";
import { requirePermission } from "@/lib/auth/session";
import { canRole } from "@/lib/auth/permissions";
import { lineResult } from "./lineResult";

type ActionResult = { ok: boolean; error?: string };

function revalidateEvent(eventId: string) {
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}

// A per-event cost in cents: always an explicit non-negative integer (never null).
function validateCost(cost: number): string | null {
  if (!Number.isInteger(cost) || cost < 0) return "El costo debe ser un monto válido (≥ 0)";
  return null;
}

// `cost` omitted → snapshot the provider's catalog cost; otherwise use the value
// (0 included). Never stores null.
export async function addProviderAction(
  eventId: string,
  providerId: string,
  cost?: number,
): Promise<ActionResult> {
  const user = await requirePermission("evento.lineas");
  // Setting a per-event cost is the owner's (evento.costoPrestador). Anyone
  // else adds the provider at its catalog cost, whatever the client sent.
  const ownCost = canRole(user.role, "evento.costoPrestador") ? cost : undefined;
  if (ownCost !== undefined) {
    const err = validateCost(ownCost);
    if (err) return { ok: false, error: err };
  }
  const result = await lineResult(() => addProviderToEvent(eventId, providerId, ownCost));
  if (result.ok) revalidateEvent(eventId);
  return result;
}

// Update the explicit per-event cost of an already-attached provider.
export async function setProviderCostAction(
  eventId: string,
  providerId: string,
  cost: number,
): Promise<ActionResult> {
  await requirePermission("evento.costoPrestador");
  const err = validateCost(cost);
  if (err) return { ok: false, error: err };
  const result = await lineResult(() => setProviderCost(eventId, providerId, cost));
  if (result.ok) revalidateEvent(eventId);
  return result;
}

export async function removeProviderAction(eventId: string, providerId: string): Promise<ActionResult> {
  const user = await requirePermission("evento.lineas");
  const result = await lineResult(() => removeProviderFromEvent(eventId, providerId, user));
  if (result.ok) revalidateEvent(eventId);
  return result;
}
