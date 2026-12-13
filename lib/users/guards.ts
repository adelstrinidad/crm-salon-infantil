import type { UserRole } from "@/lib/auth/roles";

// Rules that keep the venue from locking itself out of its own system. Pure so
// they are unit-testable apart from the DB; usersService feeds them the counts.

export type UserChange = {
  actorId: string;
  target: { id: string; role: UserRole; active: boolean };
  next: { role: UserRole; active: boolean };
  // Active ADMIN users right now, including the target if it is one.
  activeAdminCount: number;
};

export const SELF_LOCKOUT_ERROR =
  "No podés quitarte el rol de administrador ni desactivar tu propia cuenta.";
export const LAST_ADMIN_ERROR = "Tiene que quedar al menos un administrador activo.";

// Returns the reason the change is refused, or null when it is allowed.
export function checkUserChange(change: UserChange): string | null {
  const { actorId, target, next, activeAdminCount } = change;
  const losesAdmin =
    target.role === "ADMIN" && target.active && (next.role !== "ADMIN" || !next.active);
  if (!losesAdmin) return null;

  // Checked first: demoting yourself is the common way to hit both rules, and
  // this message says what actually went wrong.
  if (target.id === actorId) return SELF_LOCKOUT_ERROR;
  if (activeAdminCount <= 1) return LAST_ADMIN_ERROR;
  return null;
}
