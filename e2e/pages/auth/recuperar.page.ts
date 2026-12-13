import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";
import { Messages } from "../../enums/app/messages";

// Password recovery screen (/recuperar): two routes behind a tab switch —
// the user's own approval code (ADMIN/SUPERVISOR), and an emailed single-use link.
export class RecuperarPage {
  constructor(private readonly page: Page) {}

  get codigoTab(): Locator {
    return this.page.getByRole("tab", { name: Messages.APPROVAL_CODE_TAB });
  }

  get emailTab(): Locator {
    return this.page.getByRole("tab", { name: "Enlace por email" });
  }

  get approvalCodeInput(): Locator {
    return this.page.getByLabel(Messages.APPROVAL_CODE_TAB, { exact: true });
  }

  get passwordInput(): Locator {
    return this.page.getByLabel("Nueva contraseña", { exact: true });
  }

  get confirmPasswordInput(): Locator {
    return this.page.getByLabel("Repetir contraseña", { exact: true });
  }

  get submitButton(): Locator {
    return this.page.getByRole("button", { name: Messages.RESET_SUBMIT });
  }

  // Both tabs ask for the account email; only the active tab is rendered.
  get emailInput(): Locator {
    return this.page.getByRole("textbox", { name: "Email" });
  }

  get sendLinkButton(): Locator {
    return this.page.getByRole("button", { name: Messages.RESET_SEND_LINK });
  }

  /**
   * Open the recovery screen directly.
   * @returns {Promise<void>}
   */
  async open(): Promise<void> {
    await this.page.goto(Routes.RECUPERAR);
  }

  /**
   * Fill and submit the approval-code reset form.
   * @param {string} email - Account whose password is being reset.
   * @param {string} code - That account's own approval code.
   * @param {string} newPassword - Password to set (also used as confirmation).
   * @returns {Promise<void>}
   */
  async resetWithApprovalCode(email: string, code: string, newPassword: string): Promise<void> {
    await this.codigoTab.click();
    await this.emailInput.fill(email);
    await this.approvalCodeInput.fill(code);
    await this.passwordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(newPassword);
    await this.submitButton.click();
  }

  /**
   * Request an emailed reset link.
   * @param {string} email - Address to send the link to.
   * @returns {Promise<void>}
   */
  async requestEmailLink(email: string): Promise<void> {
    await this.emailTab.click();
    await this.emailInput.fill(email);
    await this.sendLinkButton.click();
  }
}
