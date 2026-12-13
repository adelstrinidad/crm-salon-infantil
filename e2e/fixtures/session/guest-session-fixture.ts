import { test as base, type Page } from "@playwright/test";
import { LoginPage } from "../../pages/auth/login.page";
import { CuentaPage } from "../../pages/auth/cuenta.page";
import { EventoConsumosPage } from "../../pages/eventos/evento-consumos.page";
import { SidebarComponent } from "../../pages/components/sidebar.component";

// A second, logged-out browser context next to the admin one — for specs where
// the admin sets something up and ANOTHER user then logs in (roles,
// deactivation, password resets, a supervisor authorizing with their own
// code). Isolated cookies, so the admin session the rest of the test uses is
// untouched.
export type GuestSession = {
  page: Page;
  loginPage: LoginPage;
  sidebar: SidebarComponent;
  cuentaPage: CuentaPage;
  eventoConsumosPage: EventoConsumosPage;
};

export const test = base.extend<{ guest: GuestSession }>({
  guest: async ({ browser, baseURL }, use) => {
    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    await use({
      page,
      loginPage: new LoginPage(page),
      sidebar: new SidebarComponent(page),
      cuentaPage: new CuentaPage(page),
      eventoConsumosPage: new EventoConsumosPage(page),
    });
    await context.close();
  },
});
