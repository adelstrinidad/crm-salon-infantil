import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generateEmpleado } from "../../../test-data/factories/personal/empleado.factory";
import { STAFF_COST } from "../../../test-data/static/eventos/financials";
import { EventStateLabel } from "../../../enums/app/event";
import { Messages } from "../../../enums/app/messages";
import { Routes } from "../../../enums/app/routes";

// Short form of the missing-hours badge on the events list rows.
const STAFF_PENDING_SHORT = "Falta registro";

// Running an event to the end from its own page: log the employees' real
// hours in the Personal table and "Finalizar evento" (En curso → Cerrado),
// without going through Editar.
test.describe("Eventos — registrar horas y finalizar", () => {
  test(
    "admin logs real hours on the detail page and finalizes the running event",
    { tag: "@e2e" },
    async ({ empleadoFormPage, eventoFormPage, eventoEditPage, eventoDetailPage }) => {
      const { ratePesos, hours } = STAFF_COST.basic;
      const staff = generateEmpleado({ hourlyRate: ratePesos });
      let id = "";

      await test.step("Given a started event with an employee assigned", async () => {
        await empleadoFormPage.openNew();
        await empleadoFormPage.fill(staff);
        await empleadoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoEditPage.assignStaff(staff.name, hours);
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
        await expect(eventoDetailPage.stateBadge(EventStateLabel.EN_CURSO)).toBeVisible();
        await expect(eventoDetailPage.text(Messages.STAFF_HOURS_MISSING).first()).toBeVisible();
      });

      await test.step("When the real hours are logged from the Personal table", async () => {
        await eventoDetailPage.registrarHoras(staff.name, hours);
      });

      await test.step("Then the pending flag clears", async () => {
        await expect(eventoDetailPage.text(Messages.STAFF_HOURS_MISSING)).toHaveCount(0);
      });

      await test.step("When the event is finalized", async () => {
        await eventoDetailPage.finalizarEvento();
      });

      await test.step("Then it is Cerrado and can't be finalized again", async () => {
        await expect(eventoDetailPage.stateBadge(EventStateLabel.CERRADO)).toBeVisible();
        await expect(eventoDetailPage.finalizarEventoButton).toHaveCount(0);
      });
    },
  );

  test(
    "supervisor logs hours, sees what is still pending, finalizes and lands on the list",
    { tag: "@e2e" },
    async ({ empleadoFormPage, eventoFormPage, eventoEditPage, eventoDetailPage, asSupervisor, page }) => {
      const { ratePesos, hours } = STAFF_COST.basic;
      const staff = generateEmpleado({ hourlyRate: ratePesos });
      let id = "";

      await test.step("Given the admin started an event with an employee assigned", async () => {
        await empleadoFormPage.openNew();
        await empleadoFormPage.fill(staff);
        await empleadoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoEditPage.assignStaff(staff.name, hours);
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
      });

      await test.step("When the supervisor logs the hours on the event page", async () => {
        await asSupervisor.eventoDetailPage.open(id);
        await asSupervisor.eventoDetailPage.registrarHoras(staff.name, hours);
        await expect(asSupervisor.eventoDetailPage.text(Messages.STAFF_HOURS_MISSING)).toHaveCount(0);
      });

      await test.step("Then finalizing warns that the consumos are still open", async () => {
        await asSupervisor.eventoDetailPage.finalizarEventoButton.click();
        await expect(asSupervisor.eventoDetailPage.finalizarDialog).toContainText("Los consumos siguen abiertos");
        await expect(asSupervisor.eventoDetailPage.finalizarDialog).toContainText("solo el administrador");
      });

      await test.step("When the supervisor confirms, they land on the events list", async () => {
        await asSupervisor.eventoDetailPage.finalizarDialog.getByRole("button", { name: "Sí, finalizar" }).click();
        await asSupervisor.page.waitForURL(`**${Routes.EVENTOS}`);
      });

      await test.step("And the admin sees the event Cerrado", async () => {
        await eventoDetailPage.open(id);
        await expect(eventoDetailPage.stateBadge(EventStateLabel.CERRADO)).toBeVisible();
        await expect(page.getByText(Messages.STAFF_HOURS_MISSING)).toHaveCount(0);
      });
    },
  );

  test(
    "a closed event still missing hours is found by the Personal filter until they are logged",
    { tag: "@e2e" },
    async ({ empleadoFormPage, eventoFormPage, eventoEditPage, eventoDetailPage, eventosListPage }) => {
      const { ratePesos, hours } = STAFF_COST.basic;
      const staff = generateEmpleado({ hourlyRate: ratePesos });
      const evento = generateEvento();
      let id = "";

      await test.step("Given an event finalized without logging the employee's hours", async () => {
        await empleadoFormPage.openNew();
        await empleadoFormPage.fill(staff);
        await empleadoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(evento);
        id = await eventoFormPage.reservar();
        await eventoEditPage.assignStaff(staff.name, hours);
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
        await eventoDetailPage.finalizarEvento();
      });

      await test.step("Then the Personal filter lists it as missing hours", async () => {
        await eventosListPage.filterHorasPendientes(evento.name);
        await expect(eventosListPage.row(evento.name)).toContainText(EventStateLabel.CERRADO);
        await expect(eventosListPage.row(evento.name)).toContainText(STAFF_PENDING_SHORT);
      });

      await test.step("When the hours are logged on the closed event", async () => {
        await eventoDetailPage.open(id);
        await eventoDetailPage.registrarHoras(staff.name, hours);
      });

      await test.step("Then the filter no longer finds it", async () => {
        await eventosListPage.filterHorasPendientes(evento.name);
        await expect(eventosListPage.row(evento.name)).toHaveCount(0);
      });
    },
  );
});
