import { test as base, type Browser, type Page } from "@playwright/test";
import { LoginPage } from "../../pages/auth/login.page";
import { CuentaPage } from "../../pages/auth/cuenta.page";
import { EventoConsumosPage } from "../../pages/eventos/evento-consumos.page";
import { SidebarComponent } from "../../pages/components/sidebar.component";
import { EventoDetailPage } from "../../pages/eventos/evento-detail.page";
import { EventosListPage } from "../../pages/eventos/eventos-list.page";
import { ServiciosListPage } from "../../pages/servicios/servicios-list.page";
import { CalendarioPage } from "../../pages/calendario/calendario.page";
import { StorageStatePaths } from "../../enums/util/storage";

// Extra browser contexts next to the admin one (the default `page`), each with
// isolated cookies so the admin session the rest of the test uses is untouched:
//   guest        — logged out: the admin sets something up and ANOTHER user
//                  then logs in (deactivation, password resets, own codes)
//   asSupervisor — logged in as the SUPERVISOR provisioned by auth.setup.ts
//   asPersonal   — logged in as the PERSONAL user provisioned by auth.setup.ts
export type RoleSession = {
  page: Page;
  loginPage: LoginPage;
  sidebar: SidebarComponent;
  cuentaPage: CuentaPage;
  eventoConsumosPage: EventoConsumosPage;
  eventoDetailPage: EventoDetailPage;
  eventosListPage: EventosListPage;
  serviciosListPage: ServiciosListPage;
  calendarioPage: CalendarioPage;
};
export type GuestSession = RoleSession;

type StorageState = StorageStatePaths | { cookies: []; origins: [] };

async function openSession(
  browser: Browser,
  baseURL: string | undefined,
  storageState: StorageState,
  use: (session: RoleSession) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ baseURL, storageState });
  const page = await context.newPage();
  await use({
    page,
    loginPage: new LoginPage(page),
    sidebar: new SidebarComponent(page),
    cuentaPage: new CuentaPage(page),
    eventoConsumosPage: new EventoConsumosPage(page),
    eventoDetailPage: new EventoDetailPage(page),
    eventosListPage: new EventosListPage(page),
    serviciosListPage: new ServiciosListPage(page),
    calendarioPage: new CalendarioPage(page),
  });
  await context.close();
}

export const test = base.extend<{
  guest: RoleSession;
  asSupervisor: RoleSession;
  asPersonal: RoleSession;
}>({
  guest: async ({ browser, baseURL }, use) => {
    await openSession(browser, baseURL, { cookies: [], origins: [] }, use);
  },
  asSupervisor: async ({ browser, baseURL }, use) => {
    await openSession(browser, baseURL, StorageStatePaths.SUPERVISOR, use);
  },
  asPersonal: async ({ browser, baseURL }, use) => {
    await openSession(browser, baseURL, StorageStatePaths.PERSONAL, use);
  },
});
