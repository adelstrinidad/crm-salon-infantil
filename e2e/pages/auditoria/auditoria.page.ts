import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";

/** Audit feed (/auditoria) — ADMIN only. Desktop table; mobile card list. */
export class AuditoriaPage {
  constructor(private readonly page: Page) {}

  get heading(): Locator {
    return this.page.getByRole("heading", { name: "Auditoría" });
  }

  /**
   * The desktop table row that mentions `text` (an event name, a client…).
   * @param {string} text - Text unique to the audited entity.
   * @returns {Locator}
   */
  rowFor(text: string): Locator {
    return this.page.getByRole("row").filter({ hasText: text });
  }

  /**
   * Open the audit feed.
   * @returns {Promise<void>}
   */
  async open(): Promise<void> {
    await this.page.goto(Routes.AUDITORIA);
  }
}
