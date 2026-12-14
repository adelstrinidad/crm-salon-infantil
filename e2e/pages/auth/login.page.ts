import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";
import { Messages } from "../../enums/app/messages";
import { AdminCredentials } from "../../config/credentials";

export class LoginPage {
  constructor(private readonly page: Page) {}

  get emailInput(): Locator {
    return this.page.getByRole("textbox", { name: "Email" });
  }

  get passwordInput(): Locator {
    return this.page.getByRole("textbox", { name: "Contraseña" });
  }

  get submitButton(): Locator {
    return this.page.getByRole("button", { name: Messages.LOGIN_SUBMIT });
  }

  // "Elegí tu contraseña" (/cambiar-password): first login after an admin
  // chose this user's password.
  get choosePasswordHeading(): Locator {
    return this.page.getByRole("heading", { name: "Elegí tu contraseña" });
  }
  get newPasswordInput(): Locator {
    return this.page.getByLabel("Nueva contraseña", { exact: true });
  }
  get confirmNewPasswordInput(): Locator {
    return this.page.getByLabel("Repetir contraseña", { exact: true });
  }
  get saveOwnPasswordButton(): Locator {
    return this.page.getByRole("button", { name: "Guardar contraseña" });
  }
  get reusedPasswordError(): Locator {
    return this.page.getByText("Elegí una contraseña distinta a la que te dieron.");
  }

  get errorMessage(): Locator {
    return this.page.getByText(/credenciales|inválid|error/i);
  }

  /**
   * Open the login page.
   * @returns {Promise<void>}
   */
  async open(): Promise<void> {
    await this.page.goto(Routes.LOGIN);
  }

  /**
   * Log in and wait for the post-login redirect to the events list.
   * @param {string} [email] - Defaults to the seeded admin email.
   * @param {string} [password] - Defaults to the seeded admin password.
   * @returns {Promise<void>}
   */
  /**
   * Submit credentials that an admin chose, landing on "Elegí tu contraseña".
   * @param {string} email - Account email.
   * @param {string} temporaryPassword - Password the admin set.
   * @returns {Promise<void>}
   */
  async loginWithTemporaryPassword(email: string, temporaryPassword: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(temporaryPassword);
    await this.submitButton.click();
    await this.page.waitForURL(`**${Routes.CAMBIAR_PASSWORD}`);
  }

  /**
   * Choose your own password on the "Elegí tu contraseña" screen.
   * @param {string} password - New password (also typed as confirmation).
   * @returns {Promise<void>}
   */
  async chooseOwnPassword(password: string): Promise<void> {
    await this.newPasswordInput.fill(password);
    await this.confirmNewPasswordInput.fill(password);
    await this.saveOwnPasswordButton.click();
  }

  /**
   * First login of an account an admin created (or reset): log in with the
   * temporary password, choose your own, and land on the events list.
   * @param {string} email - Account email.
   * @param {string} temporaryPassword - Password the admin set.
   * @param {string} ownPassword - Password the user chooses.
   * @returns {Promise<void>}
   */
  async loginFirstTime(email: string, temporaryPassword: string, ownPassword: string): Promise<void> {
    await this.loginWithTemporaryPassword(email, temporaryPassword);
    await this.chooseOwnPassword(ownPassword);
    await this.page.waitForURL(`**${Routes.EVENTOS}`);
  }

  async login(email = AdminCredentials.email, password = AdminCredentials.password): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
    await this.page.waitForURL(`**${Routes.EVENTOS}`);
  }
}
