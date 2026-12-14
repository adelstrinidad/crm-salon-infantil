"use server";

import { revalidatePath } from "next/cache";
import {
  eventTypeFormSchema,
  type EventTypeFormInput,
  createEventType,
  updateEventType,
  deleteEventType,
} from "@/lib/eventTypes/eventTypeService";
import { requirePermission } from "@/lib/auth/session";
import { requireApprovedPermission } from "@/lib/auth/requireApproval";
import type { ApprovalInput } from "@/lib/auth/schema";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createEventTypeAction(input: EventTypeFormInput): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = eventTypeFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await createEventType(parsed.data);
  revalidatePath("/tipos-evento");
  return { ok: true };
}

export async function updateEventTypeAction(id: string, input: EventTypeFormInput): Promise<ActionResult> {
  await requirePermission("catalogo.editar");
  const parsed = eventTypeFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateEventType(id, parsed.data);
  revalidatePath("/tipos-evento");
  return { ok: true };
}

export async function deleteEventTypeAction(id: string, approval: ApprovalInput): Promise<ActionResult> {
  const approved = await requireApprovedPermission("catalogo.eliminar", approval);
  if (!approved.ok) return approved;
  await deleteEventType(id);
  revalidatePath("/tipos-evento");
  return { ok: true };
}
