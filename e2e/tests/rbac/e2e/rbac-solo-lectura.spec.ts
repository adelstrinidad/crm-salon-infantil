import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";

// Read-only views per role (docs/rbac-plan.md §4): the "zona contable" —
// costs, margins, movements — is the owner's. The supervisor still sees what
// the client is charged and owes (they register cobros); floor staff see no
// money and only today's events.
test.describe("RBAC — vistas de solo lectura", () => {
  test("SUPERVISOR sees price and cobros, but no costs, margins or movements", { tag: "@e2e" }, async ({ eventoFormPage, asSupervisor }) => {
    let id = "";

    await test.step("Given an event the admin reserved", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      id = await eventoFormPage.reservar();
    });

    await test.step("When the supervisor opens it", async () => {
      await asSupervisor.eventoDetailPage.open(id);
    });

    await test.step("Then price and cobros show, the accounting does not", async () => {
      await expect(asSupervisor.eventoDetailPage.sectionHeading("Precio y cobros")).toBeVisible();
      await expect(asSupervisor.eventoDetailPage.sectionHeading("Contabilidad")).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.sectionHeading("Movimientos")).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.costFigures).toHaveCount(0);
      await expect(asSupervisor.eventoDetailPage.editarLink).toBeVisible();
    });

    await test.step("And the catalog is read-only, without costs", async () => {
      await asSupervisor.serviciosListPage.open();
      await expect(asSupervisor.serviciosListPage.heading).toBeVisible();
      await expect(asSupervisor.serviciosListPage.newButton).toHaveCount(0);
      await expect(asSupervisor.serviciosListPage.costColumnHeader).toHaveCount(0);
    });
  });

  test("PERSONAL sees today's events and no money", { tag: "@e2e" }, async ({ eventoFormPage, asPersonal }) => {
    let id = "";

    await test.step("Given an event the admin reserved", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      id = await eventoFormPage.reservar();
    });

    await test.step("Then the staff's list is today's, with no way to create", async () => {
      await asPersonal.eventosListPage.goto();
      await expect(asPersonal.eventosListPage.heading("Eventos de hoy")).toBeVisible();
      await expect(asPersonal.eventosListPage.newButton).toHaveCount(0);
    });

    await test.step("And an event's detail has no money and no editing", async () => {
      await asPersonal.eventoDetailPage.open(id);
      await expect(asPersonal.eventoDetailPage.sectionHeading("Precio y cobros")).toHaveCount(0);
      await expect(asPersonal.eventoDetailPage.sectionHeading("Contabilidad")).toHaveCount(0);
      await expect(asPersonal.eventoDetailPage.editarLink).toHaveCount(0);
    });
  });
});
