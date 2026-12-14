import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PERMISSIONS, PERMISSION_KEYS, canRole, needsApproval } from "./permissions";
import { USER_ROLES } from "./roles";

describe("PERMISSIONS invariants", () => {
  it.each(PERMISSION_KEYS)("%s grants at least one known role, without duplicates", (key) => {
    const roles = PERMISSIONS[key].roles;
    expect(roles.length).toBeGreaterThan(0);
    for (const role of roles) expect(USER_ROLES).toContain(role);
    expect(new Set(roles).size).toBe(roles.length);
  });

  it("ADMIN can do everything", () => {
    for (const key of PERMISSION_KEYS) expect(canRole("ADMIN", key)).toBe(true);
  });

  it("an approval-gated action is never open to PERSONAL, except voiding a consumo", () => {
    const personalWithApproval = PERMISSION_KEYS.filter(
      (key) => needsApproval(key) && canRole("PERSONAL", key)
    );
    expect(personalWithApproval).toEqual(["consumo.anular"]);
  });

  it("PERSONAL only gets the floor actions of a running event", () => {
    const personal = PERMISSION_KEYS.filter((key) => canRole("PERSONAL", key));
    expect(personal.sort()).toEqual(["consumo.anular", "consumo.cargar", "consumo.cobrarInvitado"]);
  });
});

describe("canRole", () => {
  it("follows the matrix", () => {
    expect(canRole("PERSONAL", "consumo.cargar")).toBe(true);
    expect(canRole("PERSONAL", "evento.crear")).toBe(false);
    expect(canRole("SUPERVISOR", "evento.crear")).toBe(true);
    expect(canRole("SUPERVISOR", "evento.costoPrestador")).toBe(false);
    expect(canRole("SUPERVISOR", "pago.anular")).toBe(false);
  });
});

// Every exported Server Action in these files must declare its permission. A
// bare requireSession() would let any logged-in role (PERSONAL included) run it.
const GUARDED_ACTION_FILES = [
  "app/(dashboard)/eventos/actions.ts",
  "app/(dashboard)/eventos/[id]/actions.ts",
  "app/(dashboard)/eventos/[id]/services-actions.ts",
  "app/(dashboard)/eventos/[id]/providers-actions.ts",
  "app/(dashboard)/eventos/[id]/staff-actions.ts",
  "app/(dashboard)/eventos/[id]/bonificados-actions.ts",
  "app/(dashboard)/eventos/[id]/consumos-actions.ts",
  "app/(dashboard)/servicios/actions.ts",
  "app/(dashboard)/tipos-evento/actions.ts",
  "app/(dashboard)/prestadores/actions.ts",
  "app/(dashboard)/personal/actions.ts",
  "app/(dashboard)/proveedores/actions.ts",
  "app/(dashboard)/clientes/actions.ts",
  "app/(dashboard)/insumos/actions.ts",
  "app/(dashboard)/compras/actions.ts",
];

// Splits a file into "export async function X(...) { ...body }" chunks, each
// running up to the next exported function.
function exportedActions(source: string): { name: string; body: string }[] {
  const parts = source.split(/(?=export async function )/).slice(1);
  return parts.map((body) => ({ name: body.match(/export async function (\w+)/)![1], body }));
}

describe("Server Action coverage", () => {
  it.each(GUARDED_ACTION_FILES)("%s guards every action with a known permission", (file) => {
    const source = readFileSync(path.resolve(__dirname, "../..", file), "utf8");
    const actions = exportedActions(source);
    expect(actions.length).toBeGreaterThan(0);

    expect(source).not.toMatch(/requireSession\(/);
    for (const { name, body } of actions) {
      const key = body.match(/await requirePermission\("([^"]+)"\)/)?.[1];
      expect(key, `${name} must call requirePermission`).toBeDefined();
      expect(PERMISSION_KEYS, `${name} uses an unknown permission`).toContain(key);
    }
  });
});
