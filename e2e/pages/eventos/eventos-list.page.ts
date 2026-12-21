import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";

/**
 * Events list page (/eventos). Owns the per-row delete flow: each row's delete
 * trigger has a unique accessible name ("Eliminar evento <name>"); confirming
 * runs deleteEventAction. A blocked delete keeps the dialog open showing the
 * reason, so this page exposes both the success (row removed) and error locators.
 */
export class EventosListPage {
  constructor(private readonly page: Page) {}

  /** The row link for an event (its name is a link to the detail page). */
  eventLink(name: string): Locator {
    return this.page.getByRole("link", { name });
  }

  /**
   * The page heading ("Eventos", or "Eventos de hoy" for floor staff).
   * @param {string} name - Exact heading text.
   * @returns {Locator}
   */
  heading(name: string): Locator {
    return this.page.getByRole("heading", { name, exact: true });
  }
  get cobroFilter(): Locator {
    return this.page.getByRole("combobox", { name: "Cobro" });
  }
  get personalFilter(): Locator {
    return this.page.getByRole("combobox", { name: "Personal" });
  }
  get filterButton(): Locator {
    return this.page.getByRole("button", { name: "Filtrar" });
  }

  /**
   * The table row of an event (desktop list).
   * @param {string} name - Event name.
   * @returns {Locator}
   */
  row(name: string): Locator {
    return this.page.getByRole("row").filter({ hasText: name });
  }

  /**
   * Narrow the list to events that still owe part of their price, through the
   * "Cobro" filter, on top of a name search.
   * @param {string} search - Name/client filter so the event lands on page 1.
   * @returns {Promise<void>}
   */
  async filterSaldoPendiente(search: string): Promise<void> {
    await this.goto(search);
    await this.cobroFilter.click();
    await this.page.getByRole("option", { name: "Con saldo pendiente" }).click();
    await this.filterButton.click();
    await this.page.waitForURL(/cobro=pendiente/);
  }

  /**
   * Narrow the list to started/past events with employees missing real hours,
   * through the "Personal" filter, on top of a name search.
   * @param {string} search - Name/client filter so the event lands on page 1.
   * @returns {Promise<void>}
   */
  async filterHorasPendientes(search: string): Promise<void> {
    await this.goto(search);
    await this.personalFilter.click();
    await this.page.getByRole("option", { name: "Falta registro de horas" }).click();
    await this.filterButton.click();
    await this.page.waitForURL(/horas=falta/);
  }

  get newButton(): Locator {
    return this.page.getByRole("link", { name: "Nuevo evento" });
  }

  /** Per-row delete trigger (unique accessible name carries the event name). */
  deleteTrigger(name: string): Locator {
    return this.page.getByRole("button", { name: `Eliminar evento ${name}` });
  }

  /** The confirm button inside the open dialog (exact, so it never matches a trigger). */
  get confirmButton(): Locator {
    return this.page.getByRole("button", { name: "Eliminar", exact: true });
  }

  get approvalCodeInput(): Locator {
    return this.page.getByLabel("Código de aprobación *");
  }

  /** Error notice shown inside the dialog when a delete is refused. */
  get dialogError(): Locator {
    return this.page.getByText(/No se puede eliminar/i);
  }

  /**
   * Open the events list, optionally filtered by a search term so a single
   * event lands on page 1 (the list is paginated and the dev DB is stateful).
   * @param {string} [search] - Name/client filter applied via the `q` param.
   * @returns {Promise<void>}
   */
  async goto(search?: string): Promise<void> {
    const url = search ? `${Routes.EVENTOS}?q=${encodeURIComponent(search)}` : Routes.EVENTOS;
    await this.page.goto(url);
  }

  /**
   * Open the delete confirmation for an event, authorize it with the
   * preselected approver's code (the logged-in admin), and confirm.
   * @param {string} name - Event name (matches the row's delete trigger).
   * @param {string} code - Approval code of the preselected approver.
   * @returns {Promise<void>}
   */
  async deleteEvent(name: string, code: string): Promise<void> {
    await this.deleteTrigger(name).click();
    await this.approvalCodeInput.fill(code);
    await this.confirmButton.click();
  }
}
