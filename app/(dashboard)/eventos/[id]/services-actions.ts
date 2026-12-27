"use server";

import { revalidatePath } from "next/cache";
import { addServiceToEvent, removeServiceFromEvent } from "@/lib/events/eventServiceLines";
import { recomputeEventTotalPrice } from "@/lib/events/eventService";
import { lineQtySchema } from "@/lib/events/schema";
import { requirePermission } from "@/lib/auth/session";
import { lineResult, type LineResult } from "./lineResult";

function revalidateEvent(eventId: string) {
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}

export async function addServiceAction(eventId: string, serviceId: string, qty: number): Promise<LineResult> {
  await requirePermission("evento.lineas");
  const parsed = lineQtySchema.safeParse(qty);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const result = await lineResult(() => addServiceToEvent(eventId, serviceId, parsed.data));
  if (!result.ok) return result;
  await recomputeEventTotalPrice(eventId);
  revalidateEvent(eventId);
  return result;
}

export async function removeServiceAction(eventId: string, serviceId: string): Promise<LineResult> {
  const user = await requirePermission("evento.lineas");
  const result = await lineResult(() => removeServiceFromEvent(eventId, serviceId, user));
  if (!result.ok) return result;
  await recomputeEventTotalPrice(eventId);
  revalidateEvent(eventId);
  return result;
}
