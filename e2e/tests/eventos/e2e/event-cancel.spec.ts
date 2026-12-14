import { test, expect } from "../../../fixtures/pom/test-options";
import { generateEvento, generateCancelReason } from "../../../test-data/factories/eventos/evento.factory";
import { EventStateLabel } from "../../../enums/app/event";
import { MANAGER_CODE } from "../../../config/credentials";

// RBAC phase 4: cancelling an event (→ Suspendido) is no longer an option of
// the Estado selector — it has its own button that asks for a reason and an
// approver's code, and the event records who cancelled, who authorized and why.
test.describe("Eventos — cancelar con aprobación", () => {
  test("cancels an event with a reason and an approval code", { tag: "@e2e" }, async ({ eventoFormPage, eventoDetailPage }) => {
    const reason = generateCancelReason();
    let id = "";

    await test.step("Given a reserved event", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      id = await eventoFormPage.reservar();
      await eventoDetailPage.open(id);
    });

    await test.step("When it is cancelled with a reason and the admin's code", async () => {
      await eventoDetailPage.cancelarEvento(reason, MANAGER_CODE);
    });

    await test.step("Then it is Suspendido and the cancellation is recorded", async () => {
      await expect(eventoDetailPage.cancellationNotice).toBeVisible();
      await expect(eventoDetailPage.stateBadge(EventStateLabel.SUSPENDIDO)).toBeVisible();
      await expect(eventoDetailPage.cancelReasonText(reason)).toBeVisible();
      await expect(eventoDetailPage.cancelarEventoButton).toHaveCount(0);
    });
  });

  test("a wrong code keeps the event as it was", { tag: "@e2e" }, async ({ eventoFormPage, eventoDetailPage }) => {
    let id = "";

    await test.step("Given a reserved event", async () => {
      await eventoFormPage.openNew();
      await eventoFormPage.fillBasics(generateEvento());
      id = await eventoFormPage.reservar();
      await eventoDetailPage.open(id);
    });

    await test.step("When cancelling with a wrong code", async () => {
      await eventoDetailPage.cancelarEvento(generateCancelReason(), `${MANAGER_CODE}-mal`);
    });

    await test.step("Then the dialog shows the refusal and nothing is recorded", async () => {
      await expect(eventoDetailPage.approvalError).toBeVisible();
      await eventoDetailPage.open(id);
      await expect(eventoDetailPage.stateBadge(EventStateLabel.RESERVADO)).toBeVisible();
      await expect(eventoDetailPage.cancellationNotice).toHaveCount(0);
    });
  });
});
