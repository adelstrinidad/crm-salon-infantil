import { test, expect } from "../../../fixtures/pom/test-options";
import {
  generateCancelReason,
  generateEvento,
} from "../../../test-data/factories/eventos/evento.factory";
import { MANAGER_CODE } from "../../../config/credentials";

// Wide enough for the event days uniqueSlot() picks.
const ALL_DATES = { from: "2020-01-01", to: "2999-12-31" };

// Only sold events are income: a quote may never happen and a cancelled event
// won't.
test.describe("Reportes — eventos no vendidos", () => {
  test(
    "quotes and cancelled events do not add to the income",
    { tag: "@e2e" },
    async ({ eventoFormPage, eventoEditPage, eventoDetailPage, reportesPage }) => {
      let income = "";

      await test.step("Given the income with a reserved event", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        await eventoFormPage.reservar();
        await eventoEditPage.addService();
        await reportesPage.open(ALL_DATES);
        income = await reportesPage.summaryCard("Ingresos eventos").innerText();
      });

      await test.step("When a quote with a service is created", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        await eventoFormPage.presupuestar();
        await eventoEditPage.addService();
      });

      await test.step("And another reserved event with a service is cancelled", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        const id = await eventoFormPage.reservar();
        await eventoEditPage.addService();
        await eventoDetailPage.open(id);
        await eventoDetailPage.cancelarEvento(generateCancelReason(), MANAGER_CODE);
        await expect(eventoDetailPage.cancellationNotice).toBeVisible();
      });

      await test.step("Then the income is the same", async () => {
        await reportesPage.open(ALL_DATES);
        await expect(reportesPage.summaryCard("Ingresos eventos")).toHaveText(income, { useInnerText: true });
      });
    },
  );
});
