import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generateInsumo } from "../../../test-data/factories/insumos/insumo.factory";
import { CONSUMOS_BILL } from "../../../test-data/static/eventos/financials";
import { Routes } from "../../../enums/app/routes";
import { Messages } from "../../../enums/app/messages";
import { money } from "../../../helpers/util/money";

// The floor staff's whole job in the app (docs/rbac-plan.md §5, "Consumos"):
// on an event a manager started, PERSONAL captures what each table orders.
// Starting the event and editing it stay with ADMIN/SUPERVISOR.
test.describe("Consumos — el turno del personal", () => {
  test(
    "PERSONAL captures a table's order on an event the admin started",
    { tag: "@e2e" },
    async ({ insumoFormPage, eventoFormPage, eventoDetailPage, asPersonal }) => {
      const { eventPricePesos, initialStock, mesa1Qty, mesa1Total } = CONSUMOS_BILL;
      const insumo = generateInsumo({ eventPrice: eventPricePesos, stockQty: initialStock });
      let id = "";

      await test.step("Given the admin starts an event with a priced insumo", async () => {
        await insumoFormPage.openNew();
        await insumoFormPage.fill(insumo);
        await insumoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
      });

      await test.step("When PERSONAL captures an order for Mesa 1", async () => {
        await asPersonal.eventoConsumosPage.open(id);
        await asPersonal.eventoConsumosPage.addLine("Mesa 1", insumo.name, mesa1Qty);
      });

      await test.step("Then the line is on the bill at the sale price", async () => {
        await expect(asPersonal.eventoConsumosPage.lineRow(insumo.name, mesa1Qty)).toContainText(
          money(mesa1Total),
        );
      });

      await test.step("But editing the event answers 404 for PERSONAL", async () => {
        const response = await asPersonal.page.goto(`${Routes.EVENTOS}/${id}/editar`);
        expect(response?.status()).toBe(404);
        await expect(asPersonal.page.getByText(Messages.NOT_FOUND).first()).toBeVisible();
      });
    },
  );
});
