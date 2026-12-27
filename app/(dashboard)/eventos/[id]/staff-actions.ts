"use server";

import { revalidatePath } from "next/cache";
import {
  addStaffToEvent,
  removeStaffFromEvent,
  setStaffActualMinutes,
} from "@/lib/events/eventStaffLines";
import { assignmentMinutesSchema } from "@/lib/staff/schema";
import { requirePermission } from "@/lib/auth/session";
import { lineResult } from "./lineResult";

type ActionResult = { ok: boolean; error?: string };

function revalidateEvent(eventId: string) {
  revalidatePath(`/eventos/${eventId}/editar`);
  revalidatePath(`/eventos/${eventId}`);
}

// Assign a staff member with an estimated number of minutes (multiple of 30).
export async function addStaffAction(
  eventId: string,
  staffId: string,
  estMinutes: number,
): Promise<ActionResult> {
  await requirePermission("evento.lineas");
  const parsed = assignmentMinutesSchema.safeParse(estMinutes);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await addStaffToEvent(eventId, staffId, parsed.data || null);
  revalidateEvent(eventId);
  return { ok: true };
}

export async function removeStaffAction(eventId: string, staffId: string): Promise<ActionResult> {
  const user = await requirePermission("evento.lineas");
  const result = await lineResult(() => removeStaffFromEvent(eventId, staffId, user));
  if (result.ok) revalidateEvent(eventId);
  return result;
}

// Log the real hours worked after the event (multiple of 30). Resolves the
// "falta registro de empleados" flag for this assignment.
export async function setStaffActualAction(
  eventId: string,
  staffId: string,
  actualMinutes: number,
): Promise<ActionResult> {
  await requirePermission("evento.horasReales");
  const parsed = assignmentMinutesSchema.safeParse(actualMinutes);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await setStaffActualMinutes(eventId, staffId, parsed.data);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudieron guardar las horas" };
  }
  revalidateEvent(eventId);
  return { ok: true };
}

// Payment lives on the dedicated Pago personal page (/pagos/personal), mirroring
// prestadores/proveedores — see app/(dashboard)/pagos/personal/actions.ts.
