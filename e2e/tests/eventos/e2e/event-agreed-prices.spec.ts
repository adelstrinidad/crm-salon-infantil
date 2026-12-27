import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generateServicio } from "../../../test-data/factories/servicios/servicio.factory";
import { CATALOG_PRICE_CHANGE } from "../../../test-data/static/eventos/financials";
import { money } from "../../../helpers/util/money";

test.describe("Eventos — precios acordados", () => {
  test(
    "raising a catalog price leaves existing events as agreed and applies to new ones",
    { tag: "@e2e" },
    async ({ servicioFormPage, serviciosListPage, eventoFormPage, eventoEditPage, eventoDetailPage }) => {
      const servicio = generateServicio({ price: String(CATALOG_PRICE_CHANGE.agreed) });
      let agreedId = "";

      await test.step("Given an event with a service at its current price", async () => {
        await servicioFormPage.openNew();
        await servicioFormPage.fill(servicio);
        await servicioFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        agreedId = await eventoFormPage.reservar();
        await eventoEditPage.addService(servicio.name);
      });

      await test.step("When the catalog price goes up", async () => {
        await serviciosListPage.open();
        await serviciosListPage.openEdit(servicio.name);
        await servicioFormPage.priceInput.fill(String(CATALOG_PRICE_CHANGE.raised));
        await servicioFormPage.submit();
      });

      await test.step("Then the event still charges and owes the agreed price", async () => {
        await eventoDetailPage.open(agreedId);
        await expect(eventoDetailPage.rowByText(servicio.name)).toContainText(money(CATALOG_PRICE_CHANGE.agreed));
        await expect(eventoDetailPage.balanceRow(money(CATALOG_PRICE_CHANGE.agreed))).toBeVisible();
      });

      await test.step("And a new event takes the new price", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        const newId = await eventoFormPage.reservar();
        await eventoEditPage.addService(servicio.name);
        await eventoDetailPage.open(newId);
        await expect(eventoDetailPage.balanceRow(money(CATALOG_PRICE_CHANGE.raised))).toBeVisible();
      });
    },
  );
});
