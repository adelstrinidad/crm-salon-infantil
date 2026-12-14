import { test, expect } from "../../../fixtures/pom/test-options";
import { Routes } from "../../../enums/app/routes";
import { Messages, RoleLabel } from "../../../enums/app/messages";
import { generateUsuario } from "../../../test-data/factories/usuarios/usuario.factory";
import { ROUTE_ACCESS_BY_ROLE } from "../../../test-data/static/rbac/route-access";

// RBAC phase 1: each role reaches only its screens (docs/rbac-plan.md §4). The
// admin (stored session) creates the user; the `guest` fixture is the separate
// browser where that user logs in. Nav links are matched `exact` because the
// accessible-name match is a substring by default ("Personal" ⊂ "Pago personal").
test.describe("RBAC — acceso por rutas", () => {
  test("PERSONAL sees only its nav items and gets 404 elsewhere", { tag: "@e2e" }, async ({ usuarioFormPage, usuariosListPage, guest }) => {
    const user = generateUsuario({ role: RoleLabel.PERSONAL });
    const expected = ROUTE_ACCESS_BY_ROLE.personal;

    await test.step("Given the admin creates a PERSONAL user", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
      await expect(usuariosListPage.rowFor(user.email)).toContainText(RoleLabel.PERSONAL);
    });

    await test.step("When that user logs in", async () => {
      await guest.loginPage.open();
      await guest.loginPage.login(user.email, user.password);
    });

    await test.step("Then the nav lists only the PERSONAL screens", async () => {
      for (const label of expected.visibleNav) {
        await expect(guest.page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
      }
      for (const label of expected.hiddenNav) {
        await expect(guest.page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
      }
    });

    await test.step("And restricted screens answer 404", async () => {
      for (const route of expected.deniedRoutes) {
        const response = await guest.page.goto(route);
        expect(response?.status(), route).toBe(404);
        await expect(guest.page.getByText(Messages.NOT_FOUND).first()).toBeVisible();
      }
    });
  });

  test("SUPERVISOR reaches Clientes but not Finanzas nor Pagos", { tag: "@e2e" }, async ({ usuarioFormPage, usuariosListPage, guest }) => {
    const user = generateUsuario({ role: RoleLabel.SUPERVISOR });
    const expected = ROUTE_ACCESS_BY_ROLE.supervisor;

    await test.step("Given the admin creates a SUPERVISOR user", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
      await expect(usuariosListPage.rowFor(user.email)).toContainText(RoleLabel.SUPERVISOR);
    });

    await test.step("When that user logs in", async () => {
      await guest.loginPage.open();
      await guest.loginPage.login(user.email, user.password);
    });

    await test.step("Then the nav lists only the SUPERVISOR screens", async () => {
      for (const label of expected.visibleNav) {
        await expect(guest.page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
      }
      for (const label of expected.hiddenNav) {
        await expect(guest.page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
      }
    });

    await test.step("And Clientes opens", async () => {
      const response = await guest.page.goto(Routes.CLIENTES);
      expect(response?.status()).toBe(200);
      await expect(guest.page.getByRole("heading", { name: "Clientes" })).toBeVisible();
    });

    await test.step("And clients can be edited but not deleted (cliente.eliminar is ADMIN only)", async () => {
      // The admin flows in this suite create clients, so the list is never empty.
      await expect(guest.page.getByRole("link", { name: "Editar" }).first()).toBeVisible();
      await expect(guest.page.getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    });

    await test.step("And admin-only screens answer 404", async () => {
      for (const route of expected.deniedRoutes) {
        const response = await guest.page.goto(route);
        expect(response?.status(), route).toBe(404);
        await expect(guest.page.getByText(Messages.NOT_FOUND).first()).toBeVisible();
      }
    });
  });

  test("ADMIN keeps every nav item and admin-only screen", { tag: "@regression" }, async ({ page, cuentasListPage, pagoPrestadoresPage, reportesPage, usuariosListPage }) => {
    await test.step("Given the admin dashboard", async () => {
      await page.goto(Routes.EVENTOS);
    });

    await test.step("Then every nav item is listed", async () => {
      for (const label of ROUTE_ACCESS_BY_ROLE.admin.visibleNav) {
        await expect(page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
      }
    });

    await test.step("And the admin-only screens open", async () => {
      await cuentasListPage.open();
      await expect(cuentasListPage.heading).toBeVisible();
      await pagoPrestadoresPage.open();
      await expect(pagoPrestadoresPage.heading).toBeVisible();
      await reportesPage.open();
      await expect(reportesPage.heading).toBeVisible();
      await usuariosListPage.open();
      await expect(usuariosListPage.newButton).toBeVisible();
    });
  });
});
