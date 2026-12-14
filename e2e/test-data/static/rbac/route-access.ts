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

// The supervisor runs the day's events: no clients, no catalog, no sales.
const SUPERVISOR_NAV = [NavLabel.CALENDARIO, NavLabel.EVENTOS, NavLabel.INSUMOS] as const;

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
      Routes.CLIENTES, // clients, the catalog and building events are the owner's
      Routes.SERVICIOS,
      Routes.EVENTOS_NUEVO,
    ],
  },
  admin: {
    visibleNav: ALL_NAV,
  },
} as const;
