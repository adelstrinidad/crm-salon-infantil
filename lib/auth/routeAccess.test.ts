import { describe, it, expect } from "vitest";
import { canAccessRoute, allowedRolesFor } from "./routeAccess";
import { USER_ROLES, type UserRole } from "./roles";

const ALL: UserRole[] = ["ADMIN", "SUPERVISOR", "PERSONAL"];
const ADMIN_AND_SUPERVISOR: UserRole[] = ["ADMIN", "SUPERVISOR"];
const ADMIN_ONLY: UserRole[] = ["ADMIN"];

// Every role must get exactly the expected answer — checking only the allowed
// ones would miss a screen accidentally opened to PERSONAL.
function expectAccess(pathname: string, allowed: UserRole[]) {
  for (const role of USER_ROLES) {
    expect(canAccessRoute(pathname, role), `${role} → ${pathname}`).toBe(allowed.includes(role));
  }
}

describe("canAccessRoute — screen matrix (docs/rbac-plan.md §4)", () => {
  it.each([
    "/",
    "/calendario",
    "/eventos",
    "/eventos/cm123",
    "/eventos/cm123/consumos",
    "/eventos/cm123/consumos/reporte",
    "/insumos",
    "/insumos/cm123",
    "/cuenta",
  ])("%s is open to every role", (path) => expectAccess(path, ALL));

  it.each([
    "/eventos/nuevo",
    "/eventos/cm123/editar",
    "/eventos/cm123/presupuesto",
    "/clientes",
    "/clientes/nuevo",
    "/clientes/cm123",
    "/clientes/cm123/editar",
    "/servicios",
    "/tipos-evento",
    "/prestadores",
    "/personal",
  ])("%s is open to ADMIN and SUPERVISOR only", (path) => expectAccess(path, ADMIN_AND_SUPERVISOR));

  it.each([
    "/proveedores",
    "/proveedores/cm123/editar",
    "/compras",
    "/compras/nuevo",
    "/compras/cm123",
    "/finanzas",
    "/finanzas/cuentas/nueva",
    "/finanzas/cuentas/cm123/editar",
    "/pagos/prestadores",
    "/pagos/personal",
    "/pagos/proveedores",
    "/reportes",
    "/usuarios",
    "/usuarios/nuevo",
    "/usuarios/cm123/editar",
    "/auditoria",
    // the "zona contable" — including movements, read-only before
    "/finanzas/movimientos",
    "/finanzas/movimientos/nuevo",
    "/finanzas/movimientos/cm123/editar",
    // catalog create/edit screens: prices and costs
    "/servicios/nuevo",
    "/servicios/cm123/editar",
    "/tipos-evento/nuevo",
    "/tipos-evento/cm123/editar",
    "/prestadores/nuevo",
    "/prestadores/cm123/editar",
    "/personal/nuevo",
    "/personal/cm123/editar",
    "/insumos/nuevo",
    "/insumos/cm123/editar",
  ])("%s is ADMIN only", (path) => expectAccess(path, ADMIN_ONLY));
});

describe("canAccessRoute — matching rules", () => {
  it("denies unmapped screens to everyone but ADMIN", () => {
    expectAccess("/nueva-pantalla", ADMIN_ONLY);
    expectAccess("/finanzas/otra-cosa", ADMIN_ONLY);
  });

  it("ignores trailing and doubled slashes", () => {
    expectAccess("/clientes/", ADMIN_AND_SUPERVISOR);
    expectAccess("/eventos/cm123/editar/", ADMIN_AND_SUPERVISOR);
    expectAccess("//reportes", ADMIN_ONLY);
    expectAccess("/calendario/", ALL);
  });

  it("does not treat look-alike prefixes as the same section", () => {
    expectAccess("/eventosx", ADMIN_ONLY);
    expectAccess("/insumos-viejos", ADMIN_ONLY);
    expectAccess("/cuentas", ADMIN_ONLY);
    expectAccess("/finanzas/movimientos-x", ADMIN_ONLY);
  });

  it("only grants the root entry to the root itself", () => {
    expect(allowedRolesFor("/")).toEqual(ALL);
    expect(allowedRolesFor("/algo")).toEqual(ADMIN_ONLY);
  });

  it("prefers a static segment over a dynamic one at the same depth", () => {
    // `/eventos/nuevo` must not fall back to the all-roles `/eventos` subtree.
    expectAccess("/eventos/nuevo", ADMIN_AND_SUPERVISOR);
    expectAccess("/eventos/nuevo/", ADMIN_AND_SUPERVISOR);
  });

  it("accepts a route pattern as well as a concrete path", () => {
    expectAccess("/eventos/[id]/editar", ADMIN_AND_SUPERVISOR);
    expectAccess("/eventos/[id]/consumos", ALL);
  });
});
