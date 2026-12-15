import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generateInsumo } from "../../../test-data/factories/insumos/insumo.factory";
import { PAYMENT_LIFECYCLE, CONSUMOS_BILL } from "../../../test-data/static/eventos/financials";
import { EventStateLabel } from "../../../enums/app/event";
import { Messages } from "../../../enums/app/messages";
import { money } from "../../../helpers/util/money";
import { MANAGER_CODE } from "../../../config/credentials";

// A cobro registered by mistake is annulled where it was made — the event's
// Movimientos → Ver detalle — never edited from Movimientos: the original stays
// marked "Anulado", a compensating movement nets the account, and the event
// (state, consumos) goes back to how it was before the cobro.
test.describe("Eventos — anular un cobro", () => {
  test(
    "annulling the event's cobro steps the state back and the cobro can't be edited from Movimientos",
    { tag: "@e2e" },
    async ({ eventoFormPage, eventoEditPage, eventoDetailPage, movimientosListPage }) => {
      const { servicePrice, partial } = PAYMENT_LIFECYCLE;
      const evento = generateEvento();
      const cobroDescription = `${Messages.COBRO_DEFAULT_LABEL} ${evento.name}`;
      let id = "";

      await test.step("Given a Señado event with a partial cobro", async () => {
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(evento);
        id = await eventoFormPage.reservar();
        await eventoEditPage.addService();
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarCobro(String(partial));
        await expect(eventoDetailPage.stateBadge(EventStateLabel.SENADO)).toBeVisible();
      });

      await test.step("Then Movimientos shows the cobro without Editar", async () => {
        await movimientosListPage.open({ q: cobroDescription });
        await expect(movimientosListPage.lockNote(cobroDescription, Messages.LOCK_COBRO_EVENTO)).toBeVisible();
        await expect(movimientosListPage.editLink(cobroDescription)).toHaveCount(0);
      });

      await test.step("When the admin annuls it from the event", async () => {
        await eventoDetailPage.open(id);
        await eventoDetailPage.openMovimientosDetalle();
        await eventoDetailPage.anularCobro(cobroDescription, MANAGER_CODE);
      });

      await test.step("Then it is marked Anulado and the event owes its whole price again", async () => {
        await expect(eventoDetailPage.movementRow(cobroDescription)).toContainText(Messages.MOVEMENT_ANNULLED);
        await eventoDetailPage.closeDialog();
        await expect(eventoDetailPage.stateBadge(EventStateLabel.RESERVADO)).toBeVisible();
        await expect(eventoDetailPage.collectedRow(money(0))).toBeVisible();
        await expect(eventoDetailPage.balanceRow(money(servicePrice))).toBeVisible();
      });
    },
  );

  test(
    "annulling the consumos payment puts the bill back to pending",
    { tag: "@e2e" },
    async ({ insumoFormPage, eventoFormPage, eventoDetailPage, eventoConsumosPage }) => {
      const { eventPricePesos, initialStock, mesa1Qty, mesa1Total } = CONSUMOS_BILL;
      const insumo = generateInsumo({ eventPrice: eventPricePesos, stockQty: initialStock });
      const evento = generateEvento();
      const pagoDescription = `${Messages.CONSUMOS_DEFAULT_LABEL} ${evento.name}`;
      let id = "";

      await test.step("Given an event whose consumos bill was paid", async () => {
        await insumoFormPage.openNew();
        await insumoFormPage.fill(insumo);
        await insumoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(evento);
        id = await eventoFormPage.reservar();
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
        await eventoDetailPage.registrarConsumosLink.click();
        await eventoConsumosPage.addLine("Mesa 1", insumo.name, mesa1Qty);
        await eventoConsumosPage.cerrarConsumos();
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarPagoConsumos();
        await expect(eventoDetailPage.consumosPagadoBadge).toBeVisible();
      });

      await test.step("When the admin annuls that payment", async () => {
        await eventoDetailPage.openMovimientosDetalle();
        await eventoDetailPage.anularCobro(pagoDescription, MANAGER_CODE);
        await expect(eventoDetailPage.movementRow(pagoDescription)).toContainText(Messages.MOVEMENT_ANNULLED);
        await eventoDetailPage.closeDialog();
      });

      await test.step("Then the bill is pending again and can be charged", async () => {
        await expect(eventoDetailPage.consumosStat("Pendiente")).toContainText(money(mesa1Total));
        await expect(eventoDetailPage.registrarPagoConsumosButton).toBeVisible();
        await expect(eventoDetailPage.movimientosStat("Consumos cobrados")).toHaveCount(0);
      });
    },
  );
});
