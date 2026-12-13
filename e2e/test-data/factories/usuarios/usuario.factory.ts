import { faker } from "@faker-js/faker";
import { RoleLabel } from "../../../enums/app/messages";
import type { UsuarioFormData } from "../../../pages/usuarios/usuario-form.page";

/**
 * Dynamic happy-path user. Email and name carry a unique token so accounts
 * never collide across runs against the stateful dev.db. The password meets
 * the 8–128 length rule.
 * @param {Partial<UsuarioFormData>} [overrides] - Field overrides.
 * @returns {UsuarioFormData}
 */
/**
 * Dynamic personal approval code (ADMIN/SUPERVISOR), within the 6–64 rule.
 * @returns {string}
 */
export function generateApprovalCode(): string {
  return faker.string.alphanumeric({ length: 12 });
}

export function generateUsuario(overrides?: Partial<UsuarioFormData>): UsuarioFormData {
  const token = `${Date.now()}${faker.number.int({ min: 100, max: 999 })}`;
  return {
    name: `E2E ${faker.person.firstName()} ${token}`,
    email: `e2e-${token}@salon.test`,
    role: RoleLabel.PERSONAL,
    password: faker.internet.password({ length: 14 }),
    ...overrides,
  };
}
