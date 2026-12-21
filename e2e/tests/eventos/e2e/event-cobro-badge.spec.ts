import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { PAYMENT_LIFECYCLE } from "../../../test-data/static/eventos/financials";
import { EventStateLabel } from "../../../enums/app/event";
import { money } from "../../../helpers/util/money";

// Once an event is running or closed its state no longer says whether it was
// paid: a collection badge ("Saldo $X" / "Pagado") goes next to it, and the
// list's "Con saldo pendiente" filter finds the closed events still owing.
test.describe("Eventos — cobro visible en eventos cerrados", () => {
  test(
    "a closed event shows its balance, is found by the saldo filter, and turns Pagado once collected",
    { tag: "@e2e" },
    async ({ eventoFormPage, eventoEditPage, eventoDetailPage, eventosListPage }) => {
      const { servicePrice, partial, remaining } = PAYMENT_LIFECYCLE;
      const evento = generateEvento();
      const saldoText = `Saldo ${money(servicePrice - partial)}`;
      let id = "";

      await test.step("Given a priced event with a partial cobro, run and finalized", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(evento);
        id = await eventoFormPage.reservar();
        await eventoEditPage.addService();
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarCobro(String(partial));
        await eventoDetailPage.iniciarEvento();
        await eventoDetailPage.finalizarEvento();
      });

      await test.step("Then the detail shows Cerrado with the balance next to it", async () => {
        await expect(eventoDetailPage.stateBadge(EventStateLabel.CERRADO)).toBeVisible();
        await expect(eventoDetailPage.paymentBadge(saldoText)).toBeVisible();
      });

      await test.step("And the saldo filter lists it with the same badge", async () => {
        await eventosListPage.filterSaldoPendiente(evento.name);
        await expect(eventosListPage.row(evento.name).getByText(saldoText)).toBeVisible();
      });

      await test.step("When the remaining amount is collected", async () => {
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarCobro(String(remaining));
      });

      await test.step("Then it stays Cerrado but reads Pagado", async () => {
        await expect(eventoDetailPage.stateBadge(EventStateLabel.CERRADO)).toBeVisible();
        await expect(eventoDetailPage.paymentBadge("Pagado")).toBeVisible();
      });

      await test.step("And the saldo filter no longer finds it", async () => {
        await eventosListPage.filterSaldoPendiente(evento.name);
        await expect(eventosListPage.row(evento.name)).toHaveCount(0);
      });
    },
  );
});
