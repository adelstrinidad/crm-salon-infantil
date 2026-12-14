// Human-readable snapshots for AuditLog rows. Pure, so the wording is tested
// without a database.
import { formatMoney } from "@/lib/money";
import { MOVEMENT_TYPE_LABELS, type MovementType } from "@/lib/finanzas/schema";
import { ROLE_LABELS, type UserRole } from "@/lib/auth/roles";

export function movementAuditLabel(m: {
  type: string;
  amount: number;
  description: string | null;
}): string {
  const type = MOVEMENT_TYPE_LABELS[m.type as MovementType] ?? m.type;
  return `${type} ${formatMoney(m.amount)} — ${m.description || "sin descripción"}`;
}

type UserSnapshot = { name: string; email: string; role: UserRole; active: boolean };

// What changed on a user, e.g. "Personal → Supervisor; desactivado". Null when
// nothing the audit cares about changed (name/email typos are not logged).
export function userChangeDetail(before: UserSnapshot, after: UserSnapshot): string | null {
  const changes: string[] = [];
  if (before.role !== after.role) changes.push(`${ROLE_LABELS[before.role]} → ${ROLE_LABELS[after.role]}`);
  if (before.active !== after.active) changes.push(after.active ? "reactivado" : "desactivado");
  if (before.email !== after.email) changes.push(`email ${before.email} → ${after.email}`);
  return changes.length ? changes.join("; ") : null;
}
