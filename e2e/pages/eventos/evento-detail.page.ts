import { Locator, Page } from "@playwright/test";
import { Messages } from "../../enums/app/messages";

/** Read-only event detail page (/eventos/{id}) with the financial summary. */
export class EventoDetailPage {
  constructor(private readonly page: Page) {}

  get registrarCobroButton(): Locator {
    return this.page.getByRole("button", { name: "Registrar cobro" });
  }

  /**
   * Open an event's detail page.
   * @param {string} id - Event id.
   * @returns {Promise<void>}
   */
  async open(id: string): Promise<void> {
    await this.page.goto(`/eventos/${id}`);
  }

  /**
   * The event-state badge text (e.g. "Reservado", "Señado", "Pagado").
   * @param {string} label - State label.
   * @returns {Locator}
   */
  stateBadge(label: string): Locator {
    return this.page.getByText(label).first();
  }

  /**
   * A financial-summary row whose accessible name matches the pattern, e.g.
   * `/Saldo \$10\.000/`, `/Cobrado \$4\.000/`.
   * @param {RegExp} namePattern - Row name pattern.
   * @returns {Locator}
   */
  summaryRow(namePattern: RegExp): Locator {
    return this.page.getByRole("row", { name: namePattern });
  }

  /**
   * The "Saldo" (outstanding balance) summary row for a formatted amount.
   * @param {string} formattedMoney - e.g. money(6000) → "$6.000".
   * @returns {Locator}
   */
  balanceRow(formattedMoney: string): Locator {
    return this.summaryRow(new RegExp(`Saldo ${escapeRegExp(formattedMoney)}`));
  }

  /**
   * The "Cobrado" (collected) summary row for a formatted amount.
   * @param {string} formattedMoney - e.g. money(4000) → "$4.000".
   * @returns {Locator}
   */
  collectedRow(formattedMoney: string): Locator {
    return this.summaryRow(new RegExp(`Cobrado ${escapeRegExp(formattedMoney)}`));
  }

  /**
   * A movement table cell whose accessible name matches (e.g. /Cobro —/ for the
   * default cobro description).
   * @param {RegExp} namePattern - Cell name pattern.
   * @returns {Locator}
   */
  movementCell(namePattern: RegExp): Locator {
    return this.page.getByRole("cell", { name: namePattern }).first();
  }

  /**
   * A row identified by free text (e.g. a staff name), for status assertions.
   * @param {string} text - Text contained in the row.
   * @returns {Locator}
   */
  rowByText(text: string): Locator {
    return this.page.getByRole("row").filter({ hasText: text });
  }

  /**
   * First element showing a piece of visible text (e.g. a summary label or name).
   * @param {string} value - Visible text to match.
   * @returns {Locator}
   */
  text(value: string): Locator {
    return this.page.getByText(value).first();
  }

  /**
   * Open the "Registrar cobro" modal and record a payment from the detail page.
   * @param {string} amountPesos - Amount in pesos.
   * @returns {Promise<void>}
   */
  async registrarCobro(amountPesos: string): Promise<void> {
    await this.registrarCobroButton.click();
    await this.page.getByRole("spinbutton").fill(amountPesos);
    await this.page.getByRole("button", { name: "Cobrar" }).click();
  }

  // ── Consumos (per-table consumption) ───────────────────────────────────────

  get iniciarEventoButton(): Locator {
    return this.page.getByRole("button", { name: "Iniciar evento" });
  }
  get registrarConsumosLink(): Locator {
    return this.page.getByRole("link", { name: "Registrar consumos" });
  }
  get cerrarConsumosButton(): Locator {
    return this.page.getByRole("button", { name: "Cerrar consumos" });
  }
  get verReporteConsumosLink(): Locator {
    return this.page.getByRole("link", { name: "Ver reporte" });
  }
  get registrarPagoConsumosButton(): Locator {
    return this.page.getByRole("button", { name: "Registrar pago consumos" });
  }
  get consumosPagadoBadge(): Locator {
    return this.page.getByText(/^Pagado \d/).first();
  }

  /**
   * A consumo summary stat (Vendido / Cobrado / Pendiente) by its label — the
   * box's accessible name is "<label> <formattedMoney>".
   * @param {string} label - "Vendido" | "Cobrado" | "Pendiente".
   * @returns {Locator}
   */
  consumosStat(label: string): Locator {
    return this.statBox(label);
  }

  /**
   * A Movimientos summary stat by its label ("Cobrado del evento", "Saldo",
   * "Consumos cobrados", "Total ingresado") — accessible name "<label> <money>".
   * @param {string} label - Exact stat label.
   * @returns {Locator}
   */
  movimientosStat(label: string): Locator {
    return this.statBox(label);
  }

  // The label must be followed by the amount, so "Cobrado" never matches
  // "Cobrado del evento".
  private statBox(label: string): Locator {
    return this.page.getByRole("group", { name: new RegExp(`^${escapeRegExp(label)} \\$`) });
  }

  // ── Inline payment (prestadores / personal pending rows) ───────────────────

  /**
   * The inline "Pagar" button inside the row of a prestador or empleado.
   * @param {string} name - Row name (provider/staff).
   * @returns {Locator}
   */
  pagarButton(name: string): Locator {
    return this.rowByText(name).getByRole("button", { name: "Pagar" });
  }

  /**
   * The "Pagado …" badge inside a prestador/empleado row (visible after settling).
   * @param {string} name - Row name.
   * @returns {Locator}
   */
  pagadoBadge(name: string): Locator {
    return this.rowByText(name).getByText(/^Pagado/);
  }

  /**
   * Settle a pending prestador/empleado line inline from the detail page: expand
   * the row's "Pagar", then confirm with the default account.
   * @param {string} name - Row name (provider/staff).
   * @returns {Promise<void>}
   */
  async pagarInline(name: string): Promise<void> {
    await this.pagarButton(name).click();
    await this.rowByText(name).getByRole("button", { name: "Confirmar" }).click();
  }

  /**
   * The inline "Anular pago" button inside a settled prestador/empleado row.
   * @param {string} name - Row name.
   * @returns {Locator}
   */
  anularPagoButton(name: string): Locator {
    return this.rowByText(name).getByRole("button", { name: "Anular pago" });
  }

  /**
   * Reverse a settled payment inline: expand "Anular pago", optionally pick who
   * authorizes (otherwise the preselected supervisor stays), enter that
   * person's approval code (default reason is preselected) and confirm. The
   * row returns to pending.
   * @param {string} name - Row name (provider/staff).
   * @param {string} code - The approver's approval code.
   * @param {string} [approverName] - Approver to pick in "Supervisor".
   * @returns {Promise<void>}
   */
  async anularPagoInline(name: string, code: string, approverName?: string): Promise<void> {
    const row = this.rowByText(name);
    await this.anularPagoButton(name).click();
    if (approverName) {
      await row.getByLabel("Supervisor", { exact: true }).click();
      await this.page.getByRole("option", { name: approverName }).click();
    }
    await row.getByLabel("Código de aprobación *").fill(code);
    await row.getByRole("button", { name: "Confirmar anulación" }).click();
  }

  // ── Anular cobro (Movimientos → Ver detalle) ────────────────────────────────

  /**
   * A row of the "Ver detalle" movements dialog, by its description. Matched
   * case-sensitively, so "Cobro — X" never matches "Anulación de cobro — X".
   * @param {string} description - Movement description (or a prefix of it).
   * @returns {Locator}
   */
  movementRow(description: string): Locator {
    return this.page
      .getByRole("dialog")
      .getByRole("row")
      .filter({ hasText: new RegExp(escapeRegExp(description)) });
  }

  /**
   * Annul a cobro from the open movements dialog: pick its "Anular cobro" (the
   * form opens under the table), keep the default reason and approver, type
   * the code and confirm.
   * @param {string} description - The cobro's description.
   * @param {string} code - The approver's approval code.
   * @returns {Promise<void>}
   */
  async anularCobro(description: string, code: string): Promise<void> {
    await this.movementRow(description).getByRole("button", { name: "Anular cobro" }).click();
    const panel = this.anularCobroPanel;
    await panel.getByLabel("Código de aprobación *").fill(code);
    await panel.getByRole("button", { name: "Confirmar anulación" }).click();
    await panel.waitFor({ state: "hidden" });
  }

  /** The "Anular cobro" form that opens under the movements table. */
  get anularCobroPanel(): Locator {
    return this.page.getByRole("dialog").getByRole("region", { name: "Anular cobro" });
  }

  /**
   * Close the open dialog (Escape) so the page behind it is reachable again.
   * @returns {Promise<void>}
   */
  async closeDialog(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await this.page.getByRole("dialog").waitFor({ state: "hidden" });
  }

  // ── Resultado del evento rollup (Contabilidad card) ─────────────────────────

  get resultadoEventoHeading(): Locator {
    return this.page.getByRole("heading", { name: "Resultado del evento" });
  }

  /** Open the consumos "Ver detalle" modal (per-table line breakdown). */
  async openConsumosDetalle(): Promise<void> {
    await this.page.getByRole("button", { name: "Ver detalle de consumos" }).click();
  }

  /** Open the movimientos "Ver detalle" modal (full movement table). */
  async openMovimientosDetalle(): Promise<void> {
    await this.page.getByRole("button", { name: "Ver detalle de movimientos" }).click();
  }

  /**
   * A card heading on the detail page ("Contabilidad", "Precio y cobros",
   * "Movimientos", …) — which ones render depends on the role.
   * @param {string} name - Exact heading text.
   * @returns {Locator}
   */
  sectionHeading(name: string): Locator {
    return this.page.getByRole("heading", { name, exact: true });
  }
  get editarLink(): Locator {
    return this.page.getByRole("link", { name: "Editar", exact: true });
  }
  /** Any cost or margin label of the owner-only accounting block. */
  get costFigures(): Locator {
    return this.page.getByText(/Costo total|Ganancia estimada|Costo prestadores/);
  }

  get cancelarEventoButton(): Locator {
    return this.page.getByRole("button", { name: "Cancelar evento" });
  }
  get cancelReasonInput(): Locator {
    return this.page.getByLabel("Motivo de la cancelación");
  }
  get cancelApprovalCodeInput(): Locator {
    return this.page.getByLabel("Código de aprobación *");
  }
  get cancelConfirmButton(): Locator {
    return this.page.getByRole("button", { name: "Sí, cancelar" });
  }
  /** The "Cancelado el …" notice with who cancelled, who authorized and why. */
  get cancellationNotice(): Locator {
    return this.page.getByText(/^Cancelado el /);
  }
  /**
   * The cancellation reason as shown in the notice.
   * @param {string} reason - Reason typed when cancelling.
   * @returns {Locator}
   */
  cancelReasonText(reason: string): Locator {
    return this.page.getByText(reason);
  }
  get approvalError(): Locator {
    return this.page.getByText(Messages.APPROVAL_INVALID);
  }

  /**
   * Cancel the event (state → "Suspendido") with a reason, authorized with the
   * preselected approver's code.
   * @param {string} reason - Why the event is cancelled.
   * @param {string} code - Approval code of the preselected approver.
   * @returns {Promise<void>}
   */
  async cancelarEvento(reason: string, code: string): Promise<void> {
    await this.cancelarEventoButton.click();
    await this.cancelReasonInput.fill(reason);
    await this.cancelApprovalCodeInput.fill(code);
    await this.cancelConfirmButton.click();
  }

  /**
   * Start the event (state → "En curso") and open the consumption window.
   * @returns {Promise<void>}
   */
  async iniciarEvento(): Promise<void> {
    await this.iniciarEventoButton.click();
  }

  /**
   * The collection badge next to the state of a running/closed event
   * ("Pagado" or "Saldo $X").
   * @param {string} text - Badge text.
   * @returns {Locator}
   */
  paymentBadge(text: string): Locator {
    return this.page.getByText(text, { exact: true }).first();
  }

  get finalizarEventoButton(): Locator {
    return this.page.getByRole("button", { name: "Finalizar evento" });
  }
  get finalizarDialog(): Locator {
    return this.page.getByRole("alertdialog", { name: "¿Finalizar el evento?" });
  }

  /**
   * Finalize the running event (En curso → Cerrado) through the confirm dialog.
   * @returns {Promise<void>}
   */
  async finalizarEvento(): Promise<void> {
    await this.finalizarEventoButton.click();
    await this.finalizarDialog.getByRole("button", { name: "Sí, finalizar" }).click();
    await this.finalizarDialog.waitFor({ state: "hidden" });
  }

  /**
   * "Registrar"/"Editar" hours button on a staff row of the Personal table.
   * @param {string} name - Staff member name.
   * @returns {Locator}
   */
  registrarHorasButton(name: string): Locator {
    return this.page.getByRole("button", { name: new RegExp(`^(Registrar|Editar) horas de ${name}$`) });
  }

  /**
   * Log the real hours of a staff member from the event detail page.
   * @param {string} name - Staff member name.
   * @param {string} hours - Whole hours worked.
   * @returns {Promise<void>}
   */
  async registrarHoras(name: string, hours: string): Promise<void> {
    await this.registrarHorasButton(name).click();
    const editor = this.page.getByRole("group", { name: `Horas reales de ${name}` });
    await editor.getByLabel("Horas").fill(hours);
    await editor.getByRole("button", { name: "Guardar" }).click();
    await editor.waitFor({ state: "hidden" });
  }

  /**
   * Close the consumption bill from the detail page through the themed
   * ConfirmDialog.
   * @returns {Promise<void>}
   */
  async cerrarConsumos(): Promise<void> {
    await this.cerrarConsumosButton.click();
    await this.page.getByRole("button", { name: "Sí, cerrar" }).click();
  }

  /**
   * Open the "Registrar pago consumos" modal and confirm the bill payment
   * (amount is server-computed; only the default account is used).
   * @returns {Promise<void>}
   */
  async registrarPagoConsumos(): Promise<void> {
    await this.registrarPagoConsumosButton.click();
    await this.page.getByRole("button", { name: "Cobrar consumos" }).click();
  }
}

// money() output contains "$" and "." — escape them for use inside a RegExp.
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
