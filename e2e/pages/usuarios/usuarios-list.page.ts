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

  get searchInput(): Locator {
    return this.page.getByRole("textbox", { name: "Buscar" });
  }
  get emptyResults(): Locator {
    return this.page.getByText("Sin resultados");
  }

  /**
   * Open the roster, optionally filtered by name/email so one user lands on
   * page 1 (the list is paginated and the dev DB keeps every run's users).
   * @param {string} [search] - Name or email filter applied via the `q` param.
   * @returns {Promise<void>}
   */
  async open(search?: string): Promise<void> {
    const url = search ? `${Routes.USUARIOS}?q=${encodeURIComponent(search)}` : Routes.USUARIOS;
    await this.page.goto(url);
  }
}
