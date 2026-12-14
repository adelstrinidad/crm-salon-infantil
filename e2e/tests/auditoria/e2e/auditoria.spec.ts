import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento, generateCancelReason } from "../../../test-data/factories/eventos/evento.factory";
import { MANAGER_CODE } from "../../../config/credentials";

// RBAC phase 5: a sensitive operation lands in /auditoria with what was done,
// to what, why, and who did / authorized it. (Non-admins get a 404 there —
// covered by rbac-rutas via the route-access matrix.)
test.describe("Auditoría", () => {
  test("a cancelled event shows up with its reason and who did it", { tag: "@e2e" }, async ({ eventoFormPage, eventoDetailPage, auditoriaPage }) => {
    const evento = generateEvento();
    const reason = generateCancelReason();

    await test.step("Given the admin cancels an event", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(evento);
      const id = await eventoFormPage.reservar();
      await eventoDetailPage.open(id);
      await eventoDetailPage.cancelarEvento(reason, MANAGER_CODE);
      await expect(eventoDetailPage.cancellationNotice).toBeVisible();
    });

    await test.step("When opening the audit feed", async () => {
      await auditoriaPage.open();
      await expect(auditoriaPage.heading).toBeVisible();
    });

    await test.step("Then the cancellation is listed with its reason and who authorized it", async () => {
      const row = auditoriaPage.rowFor(evento.name);
      await expect(row).toContainText("Canceló un evento");
      await expect(row).toContainText(reason);
      await expect(row).toContainText("autorizó");
    });
  });
});
