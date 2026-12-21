import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PERMISSIONS, PERMISSION_KEYS, canRole, needsApproval, type PermissionKey } from "./permissions";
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
    expect(canRole("SUPERVISOR", "evento.crear")).toBe(false);
    expect(canRole("SUPERVISOR", "consumo.iniciar")).toBe(true);
    expect(canRole("SUPERVISOR", "evento.costoPrestador")).toBe(false);
    // Day-of-event operator: logs real hours and finalizes the event.
    expect(canRole("SUPERVISOR", "evento.horasReales")).toBe(true);
    expect(canRole("SUPERVISOR", "evento.finalizar")).toBe(true);
    expect(canRole("PERSONAL", "evento.finalizar")).toBe(false);
    expect(canRole("PERSONAL", "evento.horasReales")).toBe(false);
    expect(canRole("SUPERVISOR", "pago.anular")).toBe(false);
  });
});

// Every exported Server Action in the dashboard must declare its permission. A
// bare requireSession() would let any logged-in role (PERSONAL included) run
// it. Files are discovered, not listed, so a new actions file is covered the
// moment it exists.
const DASHBOARD_DIR = path.resolve(__dirname, "../../app/(dashboard)");

// Guarded another way, on purpose: user management is ADMIN-only as a whole
// (requireRole("ADMIN")) and is not part of the §5 matrix.
const EXEMPT = new Set(["usuarios/actions.ts"]);

const GUARDED_ACTION_FILES = (readdirSync(DASHBOARD_DIR, { recursive: true }) as string[])
  .filter((file) => /(^|[/-])actions\.ts$/.test(path.basename(file)) && !EXEMPT.has(file))
  .sort();

// Splits a file into "export async function X(...) { ...body }" chunks, each
// running up to the next exported function.
function exportedActions(source: string): { name: string; body: string }[] {
  const parts = source.split(/(?=export async function )/).slice(1);
  return parts.map((body) => ({ name: body.match(/export async function (\w+)/)![1], body }));
}

describe("Server Action coverage", () => {
  it("finds every dashboard actions file", () => {
    // 15 files guarded today (eventos ×7, catálogo/clientes/stock ×8) plus
    // finanzas and the 4 pagos files; a drop means the discovery broke.
    expect(GUARDED_ACTION_FILES.length).toBeGreaterThanOrEqual(20);
  });

  it.each(GUARDED_ACTION_FILES)("%s guards every action with a known permission", (file) => {
    const source = readFileSync(path.join(DASHBOARD_DIR, file), "utf8");
    const actions = exportedActions(source);
    expect(actions.length).toBeGreaterThan(0);

    expect(source).not.toMatch(/requireSession\(/);
    for (const { name, body } of actions) {
      const key = body.match(/await require(?:Approved)?Permission\("([^"]+)"/)?.[1];
      expect(key, `${name} must call requirePermission`).toBeDefined();
      expect(PERMISSION_KEYS, `${name} uses an unknown permission`).toContain(key);

      // An approval-gated permission must actually check a code: either the
      // shared guard, or verifyApprovalCode where the code travels inside the
      // operation's own schema (consumo voids, payment reversals).
      if (needsApproval(key as PermissionKey)) {
        const checksCode =
          body.includes(`requireApprovedPermission("${key}"`) || body.includes("verifyApprovalCode(");
        expect(checksCode, `${name} (${key}) must verify an approval code`).toBe(true);
      }
    }
  });
});
