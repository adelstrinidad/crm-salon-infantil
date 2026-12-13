import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";
import { Messages } from "../../enums/app/messages";

// "Mi cuenta" (/cuenta): shows the login email and sets/rotates the user's own
// approval code (ADMIN/SUPERVISOR only).
// The password is not set here — it is chosen through /recuperar.
export class CuentaPage {
  constructor(private readonly page: Page) {}

  /**
   * Open the account screen.
   * @returns {Promise<void>}
   */
  async open(): Promise<void> {
    await this.page.goto(Routes.CUENTA);
  }

  get currentCodeInput(): Locator {
    return this.page.getByLabel("Código actual", { exact: true });
  }

  get codeInput(): Locator {
    return this.page.getByLabel("Código nuevo", { exact: true });
  }

  get confirmCodeInput(): Locator {
    return this.page.getByLabel("Repetir código", { exact: true });
  }

  get submitCodeButton(): Locator {
    return this.page.getByRole("button", { name: Messages.APPROVAL_CODE_ROTATE });
  }

  get setCodeButton(): Locator {
    return this.page.getByRole("button", { name: Messages.APPROVAL_CODE_SET });
  }

  get forgotCodeButton(): Locator {
    return this.page.getByRole("button", { name: Messages.FORGOT_APPROVAL_CODE });
  }

  get codeUpdatedMessage(): Locator {
    return this.page.getByText(Messages.APPROVAL_CODE_UPDATED);
  }

  get codeErrorMessage(): Locator {
    return this.page.getByText(/no es correcto|no coinciden|al menos/);
  }

  /**
   * The reveal toggle next to a secret field, named after that field.
   * @param {string} fieldLabel - Visible label of the field (e.g. "Código nuevo").
   * @returns {Locator}
   */
  revealToggle(fieldLabel: string): Locator {
    return this.page.getByRole("button", { name: `Mostrar ${fieldLabel}` });
  }

  /**
   * Set a first approval code (the user has none yet, so no current code).
   * @param {string} code - New code (also used as confirmation).
   * @returns {Promise<void>}
   */
  async setFirstApprovalCode(code: string): Promise<void> {
    await this.codeInput.fill(code);
    await this.confirmCodeInput.fill(code);
    await this.setCodeButton.click();
  }

  /**
   * Rotate the approval code (requires the current one).
   * @param {string} current - Current approval code.
   * @param {string} next - New code (also used as confirmation).
   * @returns {Promise<void>}
   */
  async changeApprovalCode(current: string, next: string): Promise<void> {
    await this.currentCodeInput.fill(current);
    await this.codeInput.fill(next);
    await this.confirmCodeInput.fill(next);
    await this.submitCodeButton.click();
  }
}
