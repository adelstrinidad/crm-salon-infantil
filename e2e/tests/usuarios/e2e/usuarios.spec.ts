import { test, expect } from "../../../fixtures/pom/test-options";
import { Routes } from "../../../enums/app/routes";
import { Messages, NavLabel, RoleLabel } from "../../../enums/app/messages";
import { AdminCredentials } from "../../../config/credentials";
import { generateUsuario } from "../../../test-data/factories/usuarios/usuario.factory";

// The admin (stored session) manages accounts; the `guest` fixture is a
// separate logged-out browser where the managed user tries to get in.
test.describe("Usuarios", () => {
  test("the admin sees user management in the nav", { tag: "@smoke" }, async ({ page, sidebar }) => {
    await test.step("Given the admin dashboard", async () => {
      await page.goto(Routes.EVENTOS);
    });

    await test.step("When opening Usuarios from the nav", async () => {
      await sidebar.goTo(NavLabel.USUARIOS);
    });

    await test.step("Then the roster opens", async () => {
      await page.waitForURL(`**${Routes.USUARIOS}`);
      await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
    });
  });

  test(
    "a new PERSONAL user can log in but cannot reach user management",
    { tag: "@e2e" },
    async ({ usuarioFormPage, usuariosListPage, guest }) => {
      const user = generateUsuario({ role: RoleLabel.PERSONAL });

      await test.step("Given the admin creates a PERSONAL user", async () => {
        await usuarioFormPage.openNew();
        await usuarioFormPage.create(user);
        await usuariosListPage.open(user.email);
        await expect(usuariosListPage.rowFor(user.email)).toContainText(RoleLabel.PERSONAL);
        await expect(usuariosListPage.rowFor(user.email)).toContainText("Activo");
      });

      await test.step("When that user logs in", async () => {
        await guest.loginPage.open();
        await guest.loginPage.loginFirstTime(user.email, user.password, generateUsuario().password);
      });

      await test.step("Then the nav has no Usuarios link and the page answers 404", async () => {
        await expect(guest.page.getByRole("link", { name: NavLabel.EVENTOS }).first()).toBeVisible();
        await expect(guest.page.getByRole("link", { name: NavLabel.USUARIOS })).toHaveCount(0);
        await guest.page.goto(Routes.USUARIOS);
        await expect(guest.page.getByText(Messages.NOT_FOUND).first()).toBeVisible();
        await expect(guest.page.getByRole("heading", { name: "Usuarios" })).toHaveCount(0);
      });
    },
  );

  test("a deactivated user can no longer log in", { tag: "@e2e" }, async ({ usuarioFormPage, usuariosListPage, guest }) => {
    const user = generateUsuario({ role: RoleLabel.SUPERVISOR });

    await test.step("Given an existing user", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
    });

    await test.step("When the admin deactivates them", async () => {
      await usuariosListPage.open(user.email);
      await usuariosListPage.editLinkFor(user.name).click();
      await usuarioFormPage.activeCheckbox.uncheck();
      await usuarioFormPage.save();
      await usuariosListPage.open(user.email);
      await expect(usuariosListPage.rowFor(user.email)).toContainText("Inactivo");
    });

    await test.step("Then their login is refused like a wrong password", async () => {
      await guest.loginPage.open();
      await guest.loginPage.emailInput.fill(user.email);
      await guest.loginPage.passwordInput.fill(user.password);
      await guest.loginPage.submitButton.click();
      await expect(guest.page.getByText(Messages.LOGIN_INVALID)).toBeVisible();
    });
  });

  test(
    "deactivating a logged-in user ends their session on the next navigation",
    { tag: "@e2e" },
    async ({ usuarioFormPage, usuariosListPage, guest }) => {
      const user = generateUsuario();

      await test.step("Given the user is logged in", async () => {
        await usuarioFormPage.openNew();
        await usuarioFormPage.create(user);
        await guest.loginPage.open();
        await guest.loginPage.loginFirstTime(user.email, user.password, generateUsuario().password);
      });

      await test.step("When the admin deactivates them", async () => {
        await usuariosListPage.open(user.email);
        await usuariosListPage.editLinkFor(user.name).click();
        await usuarioFormPage.activeCheckbox.uncheck();
        await usuarioFormPage.save();
        await usuariosListPage.open(user.email);
        await expect(usuariosListPage.rowFor(user.email)).toContainText("Inactivo");
      });

      await test.step("Then their next navigation lands on the login screen", async () => {
        // A screen PERSONAL may open: a forbidden one would answer 404 at the
        // proxy before the deactivation check runs.
        await guest.page.goto(Routes.CALENDARIO);
        await guest.page.waitForURL(`**${Routes.LOGIN}`);
        await expect(guest.loginPage.submitButton).toBeVisible();
      });
    },
  );

  test("the admin sets a new password for a user", { tag: "@e2e" }, async ({ usuarioFormPage, usuariosListPage, guest }) => {
    const user = generateUsuario();
    const { password: newPassword } = generateUsuario();

    await test.step("Given an existing user", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
    });

    await test.step("When the admin resets their password", async () => {
      await usuariosListPage.open(user.email);
      await usuariosListPage.editLinkFor(user.name).click();
      await usuarioFormPage.resetPassword(newPassword);
      await expect(usuarioFormPage.passwordUpdatedMessage).toBeVisible();
    });

    await test.step("Then the user logs in with the new password", async () => {
      await guest.loginPage.open();
      await guest.loginPage.loginFirstTime(user.email, newPassword, generateUsuario().password);
      await expect(guest.page.getByRole("link", { name: NavLabel.EVENTOS }).first()).toBeVisible();
    });
  });

  test(
    "a new user must replace the admin's temporary password on first login",
    { tag: "@e2e" },
    async ({ usuarioFormPage, guest }) => {
      const user = generateUsuario();
      const own = generateUsuario().password;

      await test.step("Given the admin creates a user with a temporary password", async () => {
        await usuarioFormPage.openNew();
        await usuarioFormPage.create(user);
      });

      await test.step("When the user logs in with it", async () => {
        await guest.loginPage.open();
        await guest.loginPage.loginWithTemporaryPassword(user.email, user.password);
      });

      await test.step("Then they must choose their own, and can't keep the temporary one", async () => {
        await expect(guest.loginPage.choosePasswordHeading).toBeVisible();
        await guest.loginPage.chooseOwnPassword(user.password);
        await expect(guest.loginPage.reusedPasswordError).toBeVisible();
      });

      await test.step("And with their own password they reach the dashboard", async () => {
        await guest.loginPage.chooseOwnPassword(own);
        await guest.page.waitForURL(`**${Routes.EVENTOS}`);
      });
    },
  );

  test("filters the roster by name or email", { tag: "@regression" }, async ({ usuarioFormPage, usuariosListPage }) => {
    const user = generateUsuario();

    await test.step("Given a user exists", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
    });

    await test.step("When searching by their email", async () => {
      await usuariosListPage.open(user.email);
    });

    await test.step("Then only that user is listed", async () => {
      await expect(usuariosListPage.rowFor(user.email)).toBeVisible();
    });

    await test.step("And a search with no match says so", async () => {
      await usuariosListPage.open(`${user.email}-no-existe`);
      await expect(usuariosListPage.emptyResults).toBeVisible();
    });
  });

  test("refuses a duplicate email", { tag: "@regression" }, async ({ usuarioFormPage }) => {
    const user = generateUsuario();

    await test.step("Given a user with that email exists", async () => {
      await usuarioFormPage.openNew();
      await usuarioFormPage.create(user);
    });

    await test.step("When creating another user with the same email", async () => {
      await usuarioFormPage.openNew();
      const dup = generateUsuario({ email: user.email });
      await usuarioFormPage.nameInput.fill(dup.name);
      await usuarioFormPage.emailInput.fill(dup.email);
      await usuarioFormPage.passwordInput.fill(dup.password);
      await usuarioFormPage.confirmPasswordInput.fill(dup.password);
      await usuarioFormPage.createButton.click();
    });

    await test.step("Then the form explains the email is taken", async () => {
      await expect(usuarioFormPage.errorMessage).toContainText(Messages.USER_EMAIL_TAKEN);
    });
  });

  test("the admin cannot demote themselves", { tag: "@regression" }, async ({ usuarioFormPage, usuariosListPage }) => {
    await test.step("Given the admin edits their own account", async () => {
      await usuariosListPage.open(AdminCredentials.email);
      await usuariosListPage.rowFor(AdminCredentials.email).getByRole("link", { name: /^Editar/ }).click();
    });

    await test.step("When they switch their role to Supervisor and save", async () => {
      await usuarioFormPage.chooseRole(RoleLabel.SUPERVISOR);
      await usuarioFormPage.saveButton.click();
    });

    await test.step("Then the change is refused", async () => {
      await expect(usuarioFormPage.errorMessage).toContainText(Messages.USER_SELF_LOCKOUT);
    });
  });
});
