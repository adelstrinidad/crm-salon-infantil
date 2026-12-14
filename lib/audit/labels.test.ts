import { describe, it, expect } from "vitest";
import { movementAuditLabel, userChangeDetail } from "./labels";

describe("movementAuditLabel", () => {
  it("names type, amount and description", () => {
    const label = movementAuditLabel({ type: "EGRESO", amount: 150000, description: "Pago luz" });
    expect(label).toMatch(/^Egreso .*1\.500.* — Pago luz$/);
  });

  it("says so when there is no description", () => {
    expect(movementAuditLabel({ type: "INGRESO", amount: 100, description: null })).toMatch(/sin descripción$/);
  });
});

describe("userChangeDetail", () => {
  const base = { name: "Ana", email: "ana@salon.local", role: "PERSONAL" as const, active: true };

  it("reports a role change with labels", () => {
    expect(userChangeDetail(base, { ...base, role: "SUPERVISOR" })).toBe("Personal → Supervisor");
  });

  it("reports deactivation and reactivation", () => {
    expect(userChangeDetail(base, { ...base, active: false })).toBe("desactivado");
    expect(userChangeDetail({ ...base, active: false }, base)).toBe("reactivado");
  });

  it("joins several changes", () => {
    const detail = userChangeDetail(base, { ...base, role: "ADMIN", email: "ana@nuevo.local" });
    expect(detail).toBe("Personal → Administrador; email ana@salon.local → ana@nuevo.local");
  });

  it("ignores a name-only edit", () => {
    expect(userChangeDetail(base, { ...base, name: "Ana T." })).toBeNull();
  });
});
