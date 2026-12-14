// Single source of truth for "who may do what" — the action matrix of
// docs/rbac-plan.md §5, as data. Pure (no Prisma, no next/*) so the proxy, the
// UI and server code can all read it.
//
// `roles`    — the roles allowed to run the action at all.
// `approval` — the action additionally needs a supervisor/admin approval code.
//              Checked by requireApprovedPermission(), or by verifyApprovalCode
//              where the code travels in the operation's own schema.
//
// The "ver.*" keys are views, not actions: pages use canRole() with them to
// decide what to show. Hiding is UX — the actions stay guarded server-side.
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
  "evento.cancelar": { roles: MANAGERS, approval: true }, // → SUSPENDIDO, with a reason
  "evento.eliminar": { roles: ADMIN_ONLY, approval: true },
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
  "catalogo.eliminar": { roles: ADMIN_ONLY, approval: true },
  "cliente.editar": { roles: MANAGERS, approval: false }, // create/update/quickCreate
  "cliente.eliminar": { roles: ADMIN_ONLY, approval: true },
  "insumo.editar": { roles: ADMIN_ONLY, approval: false },
  "stock.ajustar": { roles: MANAGERS, approval: false },
  "compra.gestionar": { roles: ADMIN_ONLY, approval: false }, // create/update/delete

  // Finanzas
  "cuenta.gestionar": { roles: ADMIN_ONLY, approval: false }, // create/update/delete
  "movimiento.crear": { roles: ADMIN_ONLY, approval: false },
  "movimiento.editar": { roles: ADMIN_ONLY, approval: true },
  "movimiento.eliminar": { roles: ADMIN_ONLY, approval: true },

  // Vistas — what a screen may SHOW, not an action. The "zona contable" (costs,
  // margins, accounts, movements) is the owner's; the supervisor sees what the
  // client is charged and owes, because they register cobros; floor staff see
  // neither.
  "ver.costos": { roles: ADMIN_ONLY, approval: false },
  "ver.precios": { roles: MANAGERS, approval: false },
  "ver.contabilidad": { roles: ADMIN_ONLY, approval: false },
  // Floor staff only need the day's events; managers browse them all.
  "ver.todosLosEventos": { roles: MANAGERS, approval: false },
} as const satisfies Record<string, Permission>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export function canRole(role: UserRole, key: PermissionKey): boolean {
  return (PERMISSIONS[key].roles as readonly UserRole[]).includes(role);
}

export function needsApproval(key: PermissionKey): boolean {
  return PERMISSIONS[key].approval;
}
