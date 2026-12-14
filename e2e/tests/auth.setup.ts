import { test as setup, expect, type Browser } from "@playwright/test";
import { LoginPage } from "../pages/auth/login.page";
import { SidebarComponent } from "../pages/components/sidebar.component";
import { UsuarioFormPage } from "../pages/usuarios/usuario-form.page";
import { StorageStatePaths } from "../enums/util/storage";
import { RoleLabel } from "../enums/app/messages";
import { generateUsuario } from "../test-data/factories/usuarios/usuario.factory";

// Runs once before the "e2e" project (declared as its dependency).
//   1. Logs in with the seeded admin and saves that session (the default for
//      every spec).
//   2. Creates one SUPERVISOR and one PERSONAL user through /usuarios and saves
//      a session for each, consumed by the asSupervisor / asPersonal fixtures.
// Fresh users per run (Faker emails), so the stateful dev.db never collides.
setup("authenticate as admin", async ({ page }) => {
  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login();

  // Confirm we really landed in the dashboard before persisting the session.
  await expect(new SidebarComponent(page).hamburger.or(page.getByRole("link", { name: "Eventos" }).first())).toBeVisible();

  await page.context().storageState({ path: StorageStatePaths.ADMIN });
});

async function provisionRoleSession(
  browser: Browser,
  baseURL: string | undefined,
  role: RoleLabel,
  path: StorageStatePaths,
): Promise<void> {
  const user = generateUsuario({ role });

  const adminContext = await browser.newContext({ baseURL, storageState: StorageStatePaths.ADMIN });
  const usuarioFormPage = new UsuarioFormPage(await adminContext.newPage());
  await usuarioFormPage.openNew();
  await usuarioFormPage.create(user);
  await adminContext.close();

  const roleContext = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const loginPage = new LoginPage(await roleContext.newPage());
  await loginPage.open();
  await loginPage.loginFirstTime(user.email, user.password, generateUsuario().password);
  await roleContext.storageState({ path });
  await roleContext.close();
}

setup("provision supervisor and personal sessions", async ({ browser, baseURL }) => {
  await provisionRoleSession(browser, baseURL, RoleLabel.SUPERVISOR, StorageStatePaths.SUPERVISOR);
  await provisionRoleSession(browser, baseURL, RoleLabel.PERSONAL, StorageStatePaths.PERSONAL);
});
