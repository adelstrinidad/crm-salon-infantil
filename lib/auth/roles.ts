// Role vocabulary shared by the edge proxy, server code and UI. Pure — no
// Prisma import — so proxy.ts can use it without pulling the DB client.
//
// Kept in sync with `enum UserRole` in prisma/schema.prisma; the
// `satisfies` check in lib/users/schema.ts fails the build if they drift.
export const USER_ROLES = ["ADMIN", "SUPERVISOR", "PERSONAL"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Administrador",
  SUPERVISOR: "Supervisor",
  PERSONAL: "Personal",
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}
