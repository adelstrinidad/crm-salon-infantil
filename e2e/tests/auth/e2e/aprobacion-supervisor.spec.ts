import { test, expect } from "../../../fixtures/pom/test-options";
import { RoleLabel } from "../../../enums/app/messages";
import {
  generateApprovalCode,
  generateUsuario,
} from "../../../test-data/factories/usuarios/usuario.factory";
import { generateEvento } from "../../../test-data/factories/eventos/evento.factory";
import { generateInsumo } from "../../../test-data/factories/insumos/insumo.factory";
import { CONSUMOS_BILL } from "../../../test-data/static/eventos/financials";

// One approval code per supervisor: a SUPERVISOR created in /usuarios sets
// their own code in /cuenta, then authorizes a void on an event the admin
// started — by picking themselves in "Supervisor" and typing THEIR code. The
// admin (stored session) sets things up; `guest` is the supervisor's browser.
test.describe("Aprobación por supervisor", () => {
  test(
    "a supervisor sets their code and authorizes a void on an event started by the admin",
    { tag: "@e2e" },
    async ({ usuarioFormPage, insumoFormPage, eventoFormPage, eventoDetailPage, eventoConsumosPage, guest }) => {
      const supervisor = generateUsuario({ role: RoleLabel.SUPERVISOR });
      const code = generateApprovalCode();
      const insumo = generateInsumo({
        eventPrice: CONSUMOS_BILL.eventPricePesos,
        stockQty: CONSUMOS_BILL.initialStock,
      });
      let id = "";

      await test.step("Given the admin creates a SUPERVISOR", async () => {
        await usuarioFormPage.openNew();
        await usuarioFormPage.create(supervisor);
      });

      await test.step("When the supervisor sets a first approval code in Mi cuenta", async () => {
        await guest.loginPage.open();
        await guest.loginPage.loginFirstTime(supervisor.email, supervisor.password, generateUsuario().password);
        await guest.cuentaPage.open();
        // No code yet: nothing older to prove, so no "Código actual" field.
        await expect(guest.cuentaPage.currentCodeInput).toHaveCount(0);
        await guest.cuentaPage.setFirstApprovalCode(code);
      });

      await test.step("Then the code is saved and future changes ask for it", async () => {
        await expect(guest.cuentaPage.codeUpdatedMessage).toBeVisible();
        await expect(guest.cuentaPage.currentCodeInput).toBeVisible();
      });

      await test.step("Given the admin starts an event and captures a line", async () => {
        await insumoFormPage.openNew();
        await insumoFormPage.fill(insumo);
        await insumoFormPage.submit();
        await eventoFormPage.openNew();
        await eventoFormPage.fillBasics(generateEvento());
        id = await eventoFormPage.reservar();
        await eventoDetailPage.open(id);
        await eventoDetailPage.iniciarEvento();
        await eventoDetailPage.registrarConsumosLink.click();
        await eventoConsumosPage.addLine("Mesa 3", insumo.name, 1);
        await expect(eventoConsumosPage.lineRow(insumo.name, 1)).toBeVisible();
      });

      await test.step("When the supervisor voids it with their own code", async () => {
        await guest.eventoConsumosPage.open(id);
        await guest.eventoConsumosPage.voidLine(insumo.name, code, undefined, supervisor.name);
      });

      await test.step("Then the void is authorized and the line is gone", async () => {
        await expect(guest.eventoConsumosPage.anularLineButton(insumo.name)).toHaveCount(0);
        await expect(guest.eventoConsumosPage.anulacionesSection).toBeVisible();
      });

      await test.step("And the event stays in the admin's charge (still preselected)", async () => {
        await eventoConsumosPage.open(id);
        await eventoConsumosPage.addLine("Mesa 3", insumo.name, 1);
        await eventoConsumosPage.anularLineButton(insumo.name).click();
        await expect(eventoConsumosPage.approverSelect).not.toHaveText(supervisor.name);
        await expect(eventoConsumosPage.approverSelect).not.toHaveText(/Cargando|Elegí/);
      });
    },
  );
});
