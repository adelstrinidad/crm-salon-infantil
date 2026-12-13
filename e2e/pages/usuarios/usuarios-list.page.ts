import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";

/** User roster (/usuarios) — ADMIN only. Desktop table; mobile card list. */
export class UsuariosListPage {
  constructor(private readonly page: Page) {}

  get newButton(): Locator {
    return this.page.getByRole("link", { name: "Nuevo usuario" }).first();
  }

  /**
   * The desktop table row for a user, located by their unique email.
   * @param {string} email - User email.
   * @returns {Locator}
   */
  rowFor(email: string): Locator {
    return this.page.getByRole("row").filter({ hasText: email });
  }

  /**
   * Edit link for a user (named "Editar <name>").
   * @param {string} name - User display name.
   * @returns {Locator}
   */
  editLinkFor(name: string): Locator {
    return this.page.getByRole("link", { name: `Editar ${name}` }).first();
  }

  /**
   * Open the roster.
   * @returns {Promise<void>}
   */
  async open(): Promise<void> {
    await this.page.goto(Routes.USUARIOS);
  }
}
