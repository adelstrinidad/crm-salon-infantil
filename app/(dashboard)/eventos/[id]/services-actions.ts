"use server";

import { revalidatePath } from "next/cache";
import { addServiceToEvent, removeServiceFromEvent } from "@/lib/events/eventServiceLines";
import { recomputeEventTotalPrice } from "@/lib/events/eventService";
import { requirePermission } from "@/lib/auth/session";

export async function addServiceAction(eventId: string, serviceId: string, qty: number) {
  await requirePermission("evento.lineas");
  await addServiceToEvent(eventId, serviceId, qty);
  await recomputeEventTotalPrice(eventId);
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}

export async function removeServiceAction(eventId: string, serviceId: string) {
  const user = await requirePermission("evento.lineas");
  await removeServiceFromEvent(eventId, serviceId, user);
  await recomputeEventTotalPrice(eventId);
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}
