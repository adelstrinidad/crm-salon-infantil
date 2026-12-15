import { describe, it, expect } from "vitest";
import { mergeAuditFeed } from "./feed";

const at = (minute: number) => new Date(2026, 11, 14, 10, minute);

const empty = { logs: [], consumos: [], lines: [], reversals: [] };

describe("mergeAuditFeed", () => {
  const sources = {
    logs: [
      {
        id: "l1",
        at: at(5),
        action: "evento.cancelar",
        entityLabel: "Cumple Sofi",
        detail: "Lluvia",
        actorName: "Ana",
        approvedByName: "Bruno",
      },
    ],
    consumos: [
      {
        id: "c1",
        removedAt: at(10),
        eventName: "Cumple Sofi",
        insumoName: "Gaseosa",
        qty: 2,
        tableNumber: 3,
        reason: "otro",
        reasonText: "se volcó",
        actorName: null, // written before F5
        approvedByName: null,
      },
    ],
    lines: [
      { id: "x1", removedAt: at(1), kind: "provider", eventName: "Cumple Sofi", entityName: "Mago", actorName: "Ana" },
    ],
    reversals: [
      {
        id: "r1",
        kind: "compra",
        reversedAt: at(7),
        eventName: null,
        entityName: "Distribuidora",
        reason: "otro",
        reasonText: "duplicado",
        actorName: "Dueño",
        approvedByName: "Ana",
      },
    ],
  };

  it("merges every source newest first", () => {
    expect(mergeAuditFeed(sources, 10).map((e) => e.id)).toEqual(["consumo-c1", "pago-r1", "log-l1", "linea-x1"]);
  });

  it("labels each operation in Spanish", () => {
    const byId = Object.fromEntries(mergeAuditFeed(sources, 10).map((e) => [e.id, e]));
    expect(byId["log-l1"]).toMatchObject({ what: "Canceló un evento", target: "Cumple Sofi", detail: "Lluvia" });
    expect(byId["consumo-c1"]).toMatchObject({
      what: "Anuló un consumo",
      target: "Cumple Sofi — 2 × Gaseosa (mesa 3)",
    });
    expect(byId["consumo-c1"].detail).toContain("se volcó");
    expect(byId["linea-x1"]).toMatchObject({ what: "Quitó un prestador de un evento", approvedByName: null });
    expect(byId["pago-r1"]).toMatchObject({ what: "Anuló un pago", target: "Distribuidora", approvedByName: "Ana" });
  });

  it("tells an annulled cobro from an annulled pago", () => {
    for (const kind of ["cobro", "consumo"]) {
      const reversals = [{ ...sources.reversals[0], kind, eventName: "Cumple Sofi", entityName: "Familia Pérez" }];
      expect(mergeAuditFeed({ ...empty, reversals }, 10)[0]).toMatchObject({
        what: "Anuló un cobro",
        target: "Cumple Sofi — Familia Pérez",
      });
    }
  });

  it("keeps unrecorded people as null instead of guessing", () => {
    const consumo = mergeAuditFeed(sources, 10).find((e) => e.id === "consumo-c1")!;
    expect(consumo.actorName).toBeNull();
    expect(consumo.approvedByName).toBeNull();
  });

  it("cuts to the limit after sorting", () => {
    expect(mergeAuditFeed(sources, 2).map((e) => e.id)).toEqual(["consumo-c1", "pago-r1"]);
  });

  it("shows an unknown action key as is", () => {
    const logs = [{ ...sources.logs[0], action: "algo.nuevo" }];
    expect(mergeAuditFeed({ ...empty, logs }, 10)[0].what).toBe("algo.nuevo");
  });
});
