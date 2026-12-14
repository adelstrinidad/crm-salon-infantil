// Expected route gating per role (docs/rbac-plan.md §4, RBAC phase 1). Mirrors
// lib/auth/routeAccess.ts from the user's side: which nav links each role sees
// and a sample of screens that must answer 404 for it.
import { NavLabel } from "../../../enums/app/messages";
import { Routes } from "../../../enums/app/routes";

const ALL_NAV = Object.values(NavLabel);

function hiddenFrom(visible: readonly NavLabel[]): NavLabel[] {
  return ALL_NAV.filter((label) => !visible.includes(label));
}

const PERSONAL_NAV = [NavLabel.CALENDARIO, NavLabel.EVENTOS, NavLabel.INSUMOS] as const;

const SUPERVISOR_NAV = [
  NavLabel.CALENDARIO,
  NavLabel.EVENTOS,
  NavLabel.CLIENTES,
  NavLabel.SERVICIOS,
  NavLabel.TIPOS_EVENTO,
  NavLabel.PRESTADORES,
  NavLabel.PERSONAL,
  NavLabel.INSUMOS,
] as const;

export const ROUTE_ACCESS_BY_ROLE = {
  personal: {
    visibleNav: PERSONAL_NAV,
    hiddenNav: hiddenFrom(PERSONAL_NAV),
    deniedRoutes: [Routes.REPORTES, Routes.CLIENTES, Routes.EVENTOS_NUEVO, Routes.FINANZAS, Routes.AUDITORIA],
  },
  supervisor: {
    visibleNav: SUPERVISOR_NAV,
    hiddenNav: hiddenFrom(SUPERVISOR_NAV),
    deniedRoutes: [
      Routes.FINANZAS,
      Routes.MOVIMIENTOS, // the "zona contable" is the owner's
      Routes.PAGOS_PRESTADORES,
      Routes.REPORTES,
      Routes.USUARIOS,
      Routes.AUDITORIA,
      Routes.SERVICIOS_NUEVO, // the catalog is read-only for the supervisor
    ],
  },
  admin: {
    visibleNav: ALL_NAV,
  },
} as const;
