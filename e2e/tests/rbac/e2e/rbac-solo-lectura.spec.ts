import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { Routes } from "../../../enums/app/routes";
import { Messages } from "../../../enums/app/messages";

// What each role sees of an event (docs/rbac-plan.md §4). The supervisor runs
// confirmed events from today on: they see price and saldo but cannot edit,
// cancel or collect, and quotes are not theirs. Floor staff see no money and
// only today's events, or one already running.
test.describe("RBAC — vistas de solo lectura", () => {
  test("SUPERVISOR runs upcoming events: price visible, no editing, cancelling or collecting", { tag: "@e2e" }, async ({ eventoFormPage, asSupervisor }) => {
    let reservado = "";
    let presupuesto = "";

    await test.step("Given a reserved event and a quote created by the admin", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      reservado = await eventoFormPage.reservar();
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      presupuesto = await eventoFormPage.presupuestar();
    });

    await test.step("Then the supervisor's list is the upcoming events, with no way to create", async () => {
      await asSupervisor.eventosListPage.goto();
      await expect(asSupervisor.eventosListPage.heading("Próximos eventos")).toBeVisible();
      await expect(asSupervisor.eventosListPage.newButton).toHaveCount(0);
    });

    await test.step("And the reserved event shows price and saldo, but no accounting nor management", async () => {
      await asSupervisor.eventoDetailPage.open(reservado);
      await expect(asSupervisor.eventoDetailPage.sectionHeading("Precio y cobros")).toBeVisible();
      await expect(asSupervisor.eventoDetailPage.iniciarEventoButton).toBeVisible();
      await expect(asSupervisor.eventoDetailPage.sectionHeading("Contabilidad")).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.costFigures).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.editarLink).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.cancelarEventoButton).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.registrarCobroButton).toHaveCount(0);
    });

    await test.step("And a quote answers 404", async () => {
      const response = await asSupervisor.page.goto(`${Routes.EVENTOS}/${presupuesto}`);
      expect(response?.status()).toBe(404);
      await expect(asSupervisor.page.getByText(Messages.NOT_FOUND).first()).toBeVisible();
    });

    await test.step("And the calendar is read-only", async () => {
      await asSupervisor.calendarioPage.open();
      await expect(asSupervisor.calendarioPage.container).toBeVisible();
      await expect(asSupervisor.calendarioPage.newEventLink).toHaveCount(0);
    });
  });

  test("PERSONAL sees today's or running events and no money", { tag: "@e2e" }, async ({ eventoFormPage, eventoDetailPage, asPersonal }) => {
    let id = "";

    await test.step("Given an event the admin reserved for another day", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      id = await eventoFormPage.reservar();
    });

    await test.step("Then the staff's list is today's, with no way to create", async () => {
      await asPersonal.eventosListPage.goto();
      await expect(asPersonal.eventosListPage.heading("Eventos de hoy")).toBeVisible();
      await expect(asPersonal.eventosListPage.newButton).toHaveCount(0);
    });

    await test.step("And that event answers 404 until it starts", async () => {
      const response = await asPersonal.page.goto(`${Routes.EVENTOS}/${id}`);
      expect(response?.status()).toBe(404);
    });

    await test.step("When the admin starts it", async () => {
      await eventoDetailPage.open(id);
      await eventoDetailPage.iniciarEvento();
    });

    await test.step("Then its detail opens, with no money and no editing", async () => {
      await asPersonal.eventoDetailPage.open(id);
      await expect(asPersonal.eventoDetailPage.registrarConsumosLink).toBeVisible();
      await expect(asPersonal.eventoDetailPage.sectionHeading("Precio y cobros")).toHaveCount(0);
      await expect(asPersonal.eventoDetailPage.sectionHeading("Contabilidad")).toHaveCount(0);
      await expect(asPersonal.eventoDetailPage.editarLink).toHaveCount(0);
    });
  });
});
