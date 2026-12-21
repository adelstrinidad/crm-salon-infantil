import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";
import type { ProveedorFormData } from "../proveedores/proveedor-form.page";
import type { InsumoFormData } from "../insumos/insumo-form.page";

export type CompraLineInput = { insumoName: string; qty: number; unitCost: number };

/** New-purchase form (components/compras/CompraForm.tsx). */
export class CompraFormPage {
  constructor(private readonly page: Page) {}

  get submitButton(): Locator {
    return this.page.getByRole("button", { name: "Registrar compra" });
  }
  get addLineButton(): Locator {
    return this.page.getByRole("button", { name: "Agregar línea" });
  }
  get nuevoProveedorButton(): Locator {
    return this.page.getByRole("button", { name: "Nuevo proveedor" });
  }
  get nuevoInsumoButton(): Locator {
    return this.page.getByRole("button", { name: "Nuevo insumo" });
  }
  get proveedorTrigger(): Locator {
    return this.page.getByLabel("Proveedor", { exact: true });
  }
  get dialog(): Locator {
    return this.page.getByRole("dialog");
  }
  get alreadyPaidCheckbox(): Locator {
    return this.page.getByRole("checkbox", { name: "Ya está pagada" });
  }
  get paidAccountTrigger(): Locator {
    return this.page.getByLabel("Cuenta del pago", { exact: true });
  }
  get paidAccountError(): Locator {
    return this.page.getByText("Elegí la cuenta del pago");
  }

  /**
   * Check "Ya está pagada" and pick the account the payment came from.
   * @param {string} accountName - Account name (visible option label).
   * @returns {Promise<void>}
   */
  async markAlreadyPaid(accountName: string): Promise<void> {
    await this.alreadyPaidCheckbox.check();
    await this.paidAccountTrigger.click();
    await this.page.getByRole("option", { name: accountName }).click();
  }

  /**
   * Insumo picker trigger of one line.
   * @param {number} index - Zero-based line index.
   * @returns {Locator}
   */
  insumoTrigger(index: number): Locator {
    return this.page.getByLabel(`Insumo línea ${index + 1}`);
  }

  /**
   * Register a supplier from the form's "Nuevo proveedor" modal; it ends up selected.
   * @param {ProveedorFormData} data - Supplier fields.
   * @returns {Promise<void>}
   */
  async createProveedorInline(data: ProveedorFormData): Promise<void> {
    await this.nuevoProveedorButton.click();
    await this.dialog.getByLabel("Nombre").fill(data.name);
    if (data.phone) await this.dialog.getByLabel("Teléfono").fill(data.phone);
    if (data.email) await this.dialog.getByLabel("Correo electrónico").fill(data.email);
    if (data.description) await this.dialog.getByLabel("Descripción").fill(data.description);
    await this.dialog.getByRole("button", { name: "Crear proveedor" }).click();
    await this.dialog.waitFor({ state: "hidden" });
  }

  /**
   * Register a supply from the form's "Nuevo insumo" modal; it lands in the first
   * line without an insumo. Its stock starts at 0 (the modal has no stock field).
   * @param {InsumoFormData} data - Supply fields (stockQty is ignored).
   * @returns {Promise<void>}
   */
  async createInsumoInline(data: InsumoFormData): Promise<void> {
    await this.nuevoInsumoButton.click();
    await this.dialog.getByLabel("Nombre").fill(data.name);
    if (data.minStock !== undefined) await this.dialog.getByLabel("Stock mínimo").fill(String(data.minStock));
    if (data.eventPrice !== undefined) await this.dialog.getByLabel("Precio evento ($)").fill(data.eventPrice);
    await this.dialog.getByRole("button", { name: "Crear insumo" }).click();
    await this.dialog.waitFor({ state: "hidden" });
  }

  /**
   * Open the new-purchase form.
   * @returns {Promise<void>}
   */
  async openNew(): Promise<void> {
    await this.page.goto(Routes.COMPRAS_NUEVO);
  }

  /**
   * Pick the supplier in the Radix Select.
   * @param {string} name - Supplier name (visible option label).
   * @returns {Promise<void>}
   */
  async selectProveedor(name: string): Promise<void> {
    await this.page.getByLabel("Proveedor", { exact: true }).click();
    await this.page.getByRole("option", { name }).click();
  }

  /**
   * Fill a single line: pick the insumo and type qty + unit cost.
   * @param {number} index - Zero-based line index.
   * @param {CompraLineInput} line - Insumo name, quantity and unit cost (pesos).
   * @returns {Promise<void>}
   */
  async fillLine(index: number, line: CompraLineInput): Promise<void> {
    await this.page.getByLabel(`Insumo línea ${index + 1}`).click();
    await this.page.getByRole("option", { name: line.insumoName }).click();
    await this.page.getByLabel("Cantidad").nth(index).fill(String(line.qty));
    await this.page.getByLabel("Costo unit. ($)").nth(index).fill(String(line.unitCost));
  }

  /**
   * Submit the purchase and wait for redirect back to the compras list.
   * @returns {Promise<void>}
   */
  async submit(): Promise<void> {
    await this.submitButton.click();
    await this.page.waitForURL(`**${Routes.COMPRAS}`);
  }
}
