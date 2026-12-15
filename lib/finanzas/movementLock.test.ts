import { describe, it, expect } from "vitest";
import { movementLock } from "./movementLock";

const manual = { eventId: null, kind: null, reversedAt: null };

describe("movementLock", () => {
  it("leaves manual movements and transfers editable", () => {
    expect(movementLock(manual)).toEqual({ locked: false });
  });

  it.each([
    [{ ...manual, eventId: "e1" }, "Cobro de un evento"],
    [{ ...manual, eventId: "e1", kind: "consumo" }, "Cobro de consumos"],
    [{ ...manual, providerPayment: { id: "p" } }, "Pago de un evento"],
    [{ ...manual, servicePayment: { id: "p" } }, "Pago de un evento"],
    [{ ...manual, staffPayment: { id: "p" } }, "Pago de un evento"],
    [{ ...manual, compraPayment: { id: "c" } }, "Pago de una compra"],
    [{ ...manual, kind: "reversal" }, "Anulación"],
    [{ ...manual, reversedAt: new Date() }, "Anulado"],
  ])("locks what a flow wrote: %o", (movement, reason) => {
    expect(movementLock(movement)).toEqual({ locked: true, reason });
  });
});
