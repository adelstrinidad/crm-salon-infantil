"use server";

import { revalidatePath } from "next/cache";
import { addBonificadoToEvent, removeBonificadoFromEvent } from "@/lib/events/eventBonificadoLines";
import { recomputeEventTotalPrice } from "@/lib/events/eventService";
import { lineQtySchema } from "@/lib/events/schema";
import { requirePermission } from "@/lib/auth/session";
import type { LineResult } from "./lineResult";

export async function addBonificadoAction(eventId: string, serviceId: string, qty: number): Promise<LineResult> {
  await requirePermission("evento.lineas");
  const parsed = lineQtySchema.safeParse(qty);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await addBonificadoToEvent(eventId, serviceId, parsed.data);
  await recomputeEventTotalPrice(eventId);
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
  return { ok: true };
}

export async function removeBonificadoAction(eventId: string, serviceId: string) {
  await requirePermission("evento.lineas");
  await removeBonificadoFromEvent(eventId, serviceId);
  await recomputeEventTotalPrice(eventId);
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}
