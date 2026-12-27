import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generatePrestador } from "../../../test-data/factories/prestadores/prestador.factory";
import { generateServicio } from "../../../test-data/factories/servicios/servicio.factory";
import { PAYMENT_LIFECYCLE, PROVIDER_PAYMENT } from "../../../test-data/static/eventos/financials";
import { EventStateLabel } from "../../../enums/app/event";

// What was already paid or collected must keep matching the event it belongs to.
test.describe("Eventos — lo pagado coincide con el evento", () => {
  test(
    "a paid prestador can't be removed until the payment is annulled",
    { tag: "@e2e" },
    async ({ prestadorFormPage, eventoFormPage, eventoEditPage, eventoDetailPage }) => {
      const prestador = generatePrestador({ cost: PROVIDER_PAYMENT.costPesos });
      let id = "";

      await test.step("Given an event whose prestador was paid", async () => {
        await prestadorFormPage.openNew();
        await prestadorFormPage.fill(prestador);
        await prestadorFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoEditPage.addProvider(prestador.name);
        await eventoDetailPage.open(id);
        await eventoDetailPage.pagarInline(prestador.name);
        await expect(eventoDetailPage.pagadoBadge(prestador.name)).toBeVisible();
      });

      await test.step("When someone tries to remove it", async () => {
        await eventoEditPage.open(id);
        await eventoEditPage.providerRemoveButton(prestador.name).click();
      });

      await test.step("Then the page says why and the line stays", async () => {
        await expect(eventoEditPage.paidLineError).toBeVisible();
        await expect(eventoEditPage.providerRemoveButton(prestador.name)).toBeVisible();
      });
    },
  );

  test(
    "adding a service to a paid event makes it owe again, and later edits keep that",
    { tag: "@e2e" },
    async ({ servicioFormPage, eventoFormPage, eventoEditPage, eventoDetailPage }) => {
      const extra = generateServicio();
      const renamed = generateEvento();
      let id = "";

      await test.step("Given a fully paid event", async () => {
        await servicioFormPage.openNew();
        await servicioFormPage.fill(extra);
        await servicioFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoEditPage.addService();
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarCobro(String(PAYMENT_LIFECYCLE.servicePrice));
        await expect(eventoDetailPage.stateBadge(EventStateLabel.PAGADO)).toBeVisible();
      });

      await test.step("When another service is added", async () => {
        await eventoEditPage.open(id);
        await eventoEditPage.addService(extra.name);
      });

      await test.step("Then the event is back to Señado", async () => {
        await expect(eventoEditPage.estadoSelect).toContainText(EventStateLabel.SENADO);
      });

      await test.step("And renaming it afterwards doesn't mark it paid again", async () => {
        await eventoEditPage.rename(renamed.name);
        await eventoDetailPage.open(id);
        await expect(eventoDetailPage.text(renamed.name)).toBeVisible();
        await expect(eventoDetailPage.stateBadge(EventStateLabel.SENADO)).toBeVisible();
      });
    },
  );
});
