// Which role may open which dashboard screen (docs/rbac-plan.md §4). The one
// source of truth for the proxy gate, the server-side layout guards and the
// sidebar. Pure — no Prisma, no next/headers — so the proxy can import it.
import type { UserRole } from "./roles";

const ALL: readonly UserRole[] = ["ADMIN", "SUPERVISOR", "PERSONAL"];
const ADMIN_AND_SUPERVISOR: readonly UserRole[] = ["ADMIN", "SUPERVISOR"];
const ADMIN_ONLY: readonly UserRole[] = ["ADMIN"];

// Each pattern covers its whole subtree (`/clientes` also grants
// `/clientes/12/editar`); the most specific matching pattern wins, so a deeper
// entry can narrow or widen its parent. `[param]` matches any one segment.
// "👁️ solo lectura" in the plan still means the screen is reachable here — the
// read-only trimming is a later phase.
export const ROUTE_ACCESS: Readonly<Record<string, readonly UserRole[]>> = {
  "/": ALL, // redirects to /eventos; exact match only (see matchesPattern)
  "/calendario": ALL,
  "/eventos": ALL, // list, detail, consumos and its report
  "/eventos/nuevo": ADMIN_AND_SUPERVISOR,
  "/eventos/[id]/editar": ADMIN_AND_SUPERVISOR,
  "/eventos/[id]/presupuesto": ADMIN_AND_SUPERVISOR,
  "/insumos": ALL,
  "/cuenta": ALL,
  "/cambiar-password": ALL, // first login after an admin set the password
  "/clientes": ADMIN_AND_SUPERVISOR,
  // The supervisor reads the catalog (to know what exists) but its create and
  // edit screens move prices and costs — the owner's.
  "/servicios": ADMIN_AND_SUPERVISOR,
  "/servicios/nuevo": ADMIN_ONLY,
  "/servicios/[id]/editar": ADMIN_ONLY,
  "/tipos-evento": ADMIN_AND_SUPERVISOR,
  "/tipos-evento/nuevo": ADMIN_ONLY,
  "/tipos-evento/[id]/editar": ADMIN_ONLY,
  "/prestadores": ADMIN_AND_SUPERVISOR,
  "/prestadores/nuevo": ADMIN_ONLY,
  "/prestadores/[id]/editar": ADMIN_ONLY,
  "/personal": ADMIN_AND_SUPERVISOR,
  "/personal/nuevo": ADMIN_ONLY,
  "/personal/[id]/editar": ADMIN_ONLY,
  "/insumos/nuevo": ADMIN_ONLY,
  "/insumos/[id]/editar": ADMIN_ONLY,
  // The whole "zona contable" (accounts, movements, payments, reports) is the
  // owner's; the supervisor sees an event's price, cobrado and saldo instead.
  "/proveedores": ADMIN_ONLY,
  "/compras": ADMIN_ONLY,
  "/finanzas": ADMIN_ONLY,
  "/pagos": ADMIN_ONLY,
  "/reportes": ADMIN_ONLY,
  "/usuarios": ADMIN_ONLY,
  "/auditoria": ADMIN_ONLY,
};

// A screen nobody mapped yet stays closed to everyone but ADMIN, so adding a
// page can't silently expose it to the floor staff.
const DEFAULT_ROLES = ADMIN_ONLY;

function segmentsOf(path: string): string[] {
  return path.split("/").filter((s) => s.length > 0);
}

function isDynamic(segment: string): boolean {
  return segment.startsWith("[") && segment.endsWith("]");
}

type CompiledPattern = { segments: string[]; roles: readonly UserRole[] };

const PATTERNS: CompiledPattern[] = Object.entries(ROUTE_ACCESS).map(([pattern, roles]) => ({
  segments: segmentsOf(pattern),
  roles,
}));

function matchesPattern(pattern: string[], path: string[]): boolean {
  // The root entry would otherwise be a prefix of every path.
  if (pattern.length === 0) return path.length === 0;
  if (pattern.length > path.length) return false;
  return pattern.every((seg, i) => isDynamic(seg) || seg === path[i]);
}

// Negative when `a` is more specific: deeper first, then static segments beat
// dynamic ones position by position (`/eventos/nuevo` over `/eventos/[id]`).
function bySpecificity(a: string[], b: string[]): number {
  if (a.length !== b.length) return b.length - a.length;
  for (let i = 0; i < a.length; i++) {
    const aStatic = !isDynamic(a[i]);
    const bStatic = !isDynamic(b[i]);
    if (aStatic !== bStatic) return aStatic ? -1 : 1;
  }
  return 0;
}

export function allowedRolesFor(pathname: string): readonly UserRole[] {
  const path = segmentsOf(pathname);
  const best = PATTERNS.filter((p) => matchesPattern(p.segments, path)).sort((a, b) =>
    bySpecificity(a.segments, b.segments),
  )[0];
  return best ? best.roles : DEFAULT_ROLES;
}

// `pathname` may be a concrete URL path (`/eventos/12/editar`) or a route
// pattern (`/eventos/[id]/editar`) — a literal `[id]` segment matches the
// pattern's dynamic segment, so layouts can pass their own route.
export function canAccessRoute(pathname: string, role: UserRole): boolean {
  return allowedRolesFor(pathname).includes(role);
}
