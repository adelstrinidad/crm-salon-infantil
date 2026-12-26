import { test, expect } from "../../../fixtures/pom/test-options";
import { generateMovimiento } from "../../../test-data/factories/movimientos/movimiento.factory";
import { displayDate } from "../../../helpers/util/date";
import { InvalidMoney } from "../../../test-data/static/util/money";

test.describe("Movimientos — CRUD", () => {
  test(
    "should create an Ingreso movement and show it in the list",
    { tag: "@smoke" },
    async ({ movimientoFormPage, movimientosListPage }) => {
      const movimiento = generateMovimiento();

      await test.step("Given the new-movement form is open", async () => {
        await movimientoFormPage.openNew();
        await expect(movimientoFormPage.amountInput).toBeVisible();
      });

      await test.step("When an Ingreso is filled and submitted", async () => {
        await movimientoFormPage.fill(movimiento);
        await movimientoFormPage.submit();
      });

      await test.step("Then the movement is findable in the list", async () => {
        await movimientosListPage.open({ q: movimiento.description });
        await expect(
          movimientosListPage.rowByDescription(movimiento.description!),
        ).toBeVisible();
      });
    },
  );

  test(
    "should show the movement on the day that was chosen",
    { tag: "@regression" },
    async ({ movimientoFormPage, movimientosListPage }) => {
      const movimiento = generateMovimiento();

      await test.step("Given a movement recorded with a date", async () => {
        await movimientoFormPage.createMovement(movimiento);
      });

      await test.step("Then the list shows that same day", async () => {
        await movimientosListPage.open({ q: movimiento.description });
        await expect(
          movimientosListPage
            .rowByDescription(movimiento.description!)
            .getByRole("cell", { name: displayDate(movimiento.date!), exact: true }),
        ).toBeVisible();
      });
    },
  );

  test(
    "should reject submission when the account is empty",
    { tag: "@regression" },
    async ({ movimientoFormPage, page }) => {
      await test.step("Given the new-movement form is open", async () => {
        await movimientoFormPage.openNew();
        await expect(movimientoFormPage.amountInput).toBeVisible();
      });

      await test.step("When submitting without choosing a Cuenta origen", async () => {
        await movimientoFormPage.amountInput.fill("1000");
        await movimientoFormPage.submitButton.click();
      });

      await test.step("Then it stays on the form (no redirect)", async () => {
        await expect(page).toHaveURL(/\/finanzas\/movimientos\/nuevo$/);
        await expect(movimientoFormPage.errorMessage.first()).toBeVisible();
      });
    },
  );

  test(
    "should reject a zero amount with a message under Monto",
    { tag: "@regression" },
    async ({ movimientoFormPage, page }) => {
      await test.step("Given the new-movement form is open", async () => {
        await movimientoFormPage.openNew();
      });

      await test.step("When submitting an Ingreso of $0", async () => {
        await movimientoFormPage.fill(generateMovimiento({ amountPesos: InvalidMoney.ZERO.value }));
        await movimientoFormPage.submitButton.click();
      });

      await test.step("Then it stays on the form and explains the amount", async () => {
        await expect(page).toHaveURL(/\/finanzas\/movimientos\/nuevo$/);
        await expect(page.getByText(InvalidMoney.ZERO.message)).toBeVisible();
      });
    },
  );
});
