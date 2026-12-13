// Single source of truth for "who may do what" — the action matrix of
// docs/rbac-plan.md §5, as data. Pure (no Prisma, no next/*) so the proxy, the
// UI and server code can all read it.
//
// `roles`    — the roles allowed to run the action at all.
// `approval` — the action additionally needs a supervisor/admin approval code.
//              Metadata only here: requirePermission() checks the role, and the
//              code itself is verified inside the action (verifyApprovalCode).
//
// Rows marked "not wired yet" describe actions §5 plans but that are not
// enforced (or do not exist) today; they live here so the matrix stays in one
// place for the later phases that implement them.
import type { UserRole } from "./roles";

export type Permission = {
  readonly roles: readonly UserRole[];
  readonly approval: boolean;
};

const ALL = ["ADMIN", "SUPERVISOR", "PERSONAL"] as const;
const MANAGERS = ["ADMIN", "SUPERVISOR"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

export const PERMISSIONS = {
  // Eventos
  "evento.crear": { roles: MANAGERS, approval: false },
  "evento.editar": { roles: MANAGERS, approval: false },
  "evento.reprogramar": { roles: MANAGERS, approval: false },
  "evento.cancelar": { roles: MANAGERS, approval: true }, // not wired yet (→ SUSPENDIDO)
  "evento.eliminar": { roles: ADMIN_ONLY, approval: true }, // approval not wired yet
  // add/remove of services, providers, staff and bonificados on an event
  "evento.lineas": { roles: MANAGERS, approval: false },
  "evento.costoPrestador": { roles: ADMIN_ONLY, approval: false },
  "evento.horasReales": { roles: MANAGERS, approval: false },

  // Consumos — the floor staff captures and charges guests, but voiding a
  // captured line still needs a manager's code.
  "consumo.iniciar": { roles: MANAGERS, approval: false },
  "consumo.cargar": { roles: ALL, approval: false },
  "consumo.anular": { roles: ALL, approval: true },
  "consumo.cerrar": { roles: MANAGERS, approval: false },
  "consumo.cobrarInvitado": { roles: ALL, approval: false },
  "consumo.cobrarCliente": { roles: MANAGERS, approval: false },

  // Cobros y pagos
  "cobro.registrar": { roles: MANAGERS, approval: false },
  "pago.prestador": { roles: ADMIN_ONLY, approval: false },
  "pago.personal": { roles: ADMIN_ONLY, approval: false },
  "pago.compra": { roles: ADMIN_ONLY, approval: false },
  "pago.anular": { roles: ADMIN_ONLY, approval: true },

  // Catálogo (servicios, tipos de evento, prestadores, personal), clientes, stock
  "catalogo.editar": { roles: ADMIN_ONLY, approval: false },
  "catalogo.eliminar": { roles: ADMIN_ONLY, approval: true }, // approval not wired yet
  "cliente.editar": { roles: MANAGERS, approval: false }, // create/update/quickCreate
  "cliente.eliminar": { roles: ADMIN_ONLY, approval: true }, // approval not wired yet
  "insumo.editar": { roles: ADMIN_ONLY, approval: false },
  "stock.ajustar": { roles: MANAGERS, approval: false },
  "compra.gestionar": { roles: ADMIN_ONLY, approval: false }, // create/update/delete

  // Finanzas
  "cuenta.gestionar": { roles: ADMIN_ONLY, approval: false }, // create/update/delete
  "movimiento.crear": { roles: ADMIN_ONLY, approval: false },
  "movimiento.editar": { roles: ADMIN_ONLY, approval: true }, // not wired yet
  "movimiento.eliminar": { roles: ADMIN_ONLY, approval: true }, // not wired yet
} as const satisfies Record<string, Permission>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export function canRole(role: UserRole, key: PermissionKey): boolean {
  return (PERMISSIONS[key].roles as readonly UserRole[]).includes(role);
}

export function needsApproval(key: PermissionKey): boolean {
  return PERMISSIONS[key].approval;
}
