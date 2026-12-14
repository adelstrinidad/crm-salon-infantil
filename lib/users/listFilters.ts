// Pure helpers for the /usuarios list: sort whitelist, filter parsing. Kept
// Prisma-free so they're unit-testable apart from the DB query.
import { isUserRole, type UserRole } from "@/lib/auth/roles";

export type UserSortField = "name" | "email" | "createdAt";
export type SortDir = "asc" | "desc";

export const USER_SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "name:asc", label: "Nombre — A→Z" },
  { value: "name:desc", label: "Nombre — Z→A" },
  { value: "email:asc", label: "Email — A→Z" },
  { value: "createdAt:desc", label: "Alta — reciente" },
  { value: "createdAt:asc", label: "Alta — antigua" },
];

export const DEFAULT_USER_SORT = "name:asc";

const ALLOWED_FIELDS: UserSortField[] = ["name", "email", "createdAt"];

// `field:dir` from the URL → a validated sort; anything unrecognized falls
// back to name A→Z, so raw input never becomes a column name.
export function parseUserSort(value: string | undefined): { field: UserSortField; dir: SortDir } {
  const [field, dir] = (value ?? "").split(":");
  if (!ALLOWED_FIELDS.includes(field as UserSortField)) return { field: "name", dir: "asc" };
  return { field: field as UserSortField, dir: dir === "desc" ? "desc" : "asc" };
}

export const USER_STATUS_OPTIONS = [
  { value: "activos", label: "Activos" },
  { value: "inactivos", label: "Inactivos" },
] as const;

// URL params → the filters the query understands; unknown values are ignored.
export function parseUserFilters(params: { rol?: string; estado?: string }): {
  role?: UserRole;
  active?: boolean;
} {
  return {
    ...(isUserRole(params.rol) ? { role: params.rol } : {}),
    ...(params.estado === "activos" ? { active: true } : params.estado === "inactivos" ? { active: false } : {}),
  };
}
