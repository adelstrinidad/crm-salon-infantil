import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generatePrestador } from "../../../test-data/factories/prestadores/prestador.factory";
import { PROVIDER_PAYMENT } from "../../../test-data/static/eventos/financials";
import { Messages } from "../../../enums/app/messages";

// Wide enough for today's payment and for the event, which uniqueSlot() books at
// an arbitrary future day.
const ALL_DATES = { from: "2020-01-01", to: "2999-12-31" };

// The event already carries what the prestador costs. Paying it moves cash but
// must not lower the report's balance a second time.
test.describe("Reportes — pago a prestador", () => {
  test(
    "paying a prestador leaves the balance unchanged",
    { tag: "@e2e" },
    async ({ prestadorFormPage, eventoFormPage, eventoEditPage, pagoPrestadoresPage, reportesPage }) => {
      const provider = generatePrestador({ cost: PROVIDER_PAYMENT.costPesos });
      const evento = generateEvento();
      const range = ALL_DATES;
      let otherExpenses = "";
      let balance = "";

      await test.step("Given an event with an unpaid prestador", async () => {
        await prestadorFormPage.openNew();
        await prestadorFormPage.fill(provider);
        await prestadorFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(evento);
        await eventoFormPage.reservar();
        await eventoEditPage.addProvider(provider.name);
      });

      await test.step("And the balance shown before paying", async () => {
        await reportesPage.open(range);
        otherExpenses = await reportesPage.summaryCard("Otros egresos").innerText();
        balance = await reportesPage.summaryCard("Balance total").innerText();
      });

      await test.step("When the prestador is paid", async () => {
        await pagoPrestadoresPage.open();
        await pagoPrestadoresPage.pay(provider.name);
        await expect(
          pagoPrestadoresPage.rowByText(provider.name).getByText(new RegExp(Messages.PAYMENT_PAID)),
        ).toBeVisible();
      });

      await test.step("Then the balance is the same", async () => {
        await reportesPage.open(range);
        await expect(reportesPage.summaryCard("Otros egresos")).toHaveText(otherExpenses, { useInnerText: true });
        await expect(reportesPage.summaryCard("Balance total")).toHaveText(balance, { useInnerText: true });
      });
    },
  );
});
