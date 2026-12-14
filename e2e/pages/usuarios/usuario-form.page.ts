import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";
import { Messages, RoleLabel } from "../../enums/app/messages";

export type UsuarioFormData = {
  name: string;
  email: string;
  role: RoleLabel;
  password: string;
};

/** Create / edit user forms (components/usuarios/UserForms.tsx). */
export class UsuarioFormPage {
  constructor(private readonly page: Page) {}

  get nameInput(): Locator {
    return this.page.getByLabel("Nombre", { exact: true });
  }
  get emailInput(): Locator {
    return this.page.getByRole("textbox", { name: "Email" });
  }
  get roleSelect(): Locator {
    return this.page.getByLabel("Rol", { exact: true });
  }
  get activeCheckbox(): Locator {
    return this.page.getByRole("checkbox", { name: "Activo" });
  }
  get passwordInput(): Locator {
    return this.page.getByLabel("Nueva contraseña", { exact: true });
  }
  get confirmPasswordInput(): Locator {
    return this.page.getByLabel("Repetir contraseña", { exact: true });
  }
  get createButton(): Locator {
    return this.page.getByRole("button", { name: Messages.USER_CREATE_SUBMIT });
  }
  get saveButton(): Locator {
    return this.page.getByRole("button", { name: Messages.SAVE_GENERIC });
  }
  get resetPasswordButton(): Locator {
    return this.page.getByRole("button", { name: Messages.USER_PASSWORD_RESET_SUBMIT });
  }
  get passwordUpdatedMessage(): Locator {
    return this.page.getByRole("status").filter({ hasText: Messages.USER_PASSWORD_UPDATED });
  }
  get errorMessage(): Locator {
    return this.page.getByText(/No podés quitarte|Tiene que quedar|Ya existe una cuenta/);
  }

  /**
   * Open the new-user form.
   * @returns {Promise<void>}
   */
  async openNew(): Promise<void> {
    await this.page.goto(Routes.USUARIOS_NUEVO);
  }

  /**
   * Pick a role in the Radix select.
   * @param {RoleLabel} role - Visible role label.
   * @returns {Promise<void>}
   */
  async chooseRole(role: RoleLabel): Promise<void> {
    await this.roleSelect.click();
    await this.page.getByRole("option", { name: role }).click();
  }

  /**
   * Fill and submit the create form, waiting for the roster.
   * @param {UsuarioFormData} data - New user values.
   * @returns {Promise<void>}
   */
  async create(data: UsuarioFormData): Promise<void> {
    await this.nameInput.fill(data.name);
    await this.emailInput.fill(data.email);
    await this.chooseRole(data.role);
    await this.passwordInput.fill(data.password);
    await this.confirmPasswordInput.fill(data.password);
    await this.createButton.click();
    await this.page.waitForURL(`**${Routes.USUARIOS}`);
  }

  /**
   * Save the edit form and wait until the save redirected back to the roster.
   * @returns {Promise<void>}
   */
  async save(): Promise<void> {
    await this.saveButton.click();
    await this.page.waitForURL(`**${Routes.USUARIOS}`);
  }

  /**
   * Set a new password for the user being edited.
   * @param {string} password - New password (also typed as confirmation).
   * @returns {Promise<void>}
   */
  async resetPassword(password: string): Promise<void> {
    await this.passwordInput.fill(password);
    await this.confirmPasswordInput.fill(password);
    await this.resetPasswordButton.click();
  }
}
