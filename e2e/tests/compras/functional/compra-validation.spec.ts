import { test, expect } from "../../../fixtures/pom/test-options";
import { Routes } from "../../../enums/app/routes";

test.describe("Compras — validación del formulario", () => {
  test(
    "should ask for the account when 'Ya está pagada' is checked without one",
    { tag: "@regression" },
    async ({ compraFormPage, page }) => {
      await test.step("Given the new-purchase form is open", async () => {
        await compraFormPage.openNew();
      });

      await test.step("When 'Ya está pagada' is checked and the form is submitted", async () => {
        await compraFormPage.alreadyPaidCheckbox.check();
        await compraFormPage.submitButton.click();
      });

      await test.step("Then it stays on the form and asks for the account under the field", async () => {
        await expect(page).toHaveURL(new RegExp(`${Routes.COMPRAS_NUEVO}$`));
        await expect(compraFormPage.paidAccountError).toBeVisible();
      });
    },
  );
});
