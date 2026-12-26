import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseDateInput, toDateInput, VENUE_TIME_ZONE } from "./dates";
import { register } from "@/instrumentation";
import { movementSchema } from "./finanzas/schema";
import { compraSchema } from "./compras/schema";
import { cobroSchema } from "./events/schema";
import { consumoPagoSchema } from "./consumos/schema";

const originalTz = process.env.TZ;
const originalRuntime = process.env.NEXT_RUNTIME;

function restore(key: "TZ" | "NEXT_RUNTIME", value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

afterEach(() => {
  restore("TZ", originalTz);
  restore("NEXT_RUNTIME", originalRuntime);
});

describe("dates in the venue timezone", () => {
  beforeEach(() => {
    process.env.TZ = VENUE_TIME_ZONE;
  });

  it("keeps the calendar day of a date-only value", () => {
    expect(parseDateInput("2026-06-10")).toEqual(new Date(2026, 5, 10, 12));
  });

  it("reads a datetime-local value as venue time", () => {
    expect(parseDateInput("2026-06-10T15:30").toISOString()).toBe("2026-06-10T18:30:00.000Z");
  });

  it("returns an invalid date for text that is not a date", () => {
    expect(parseDateInput("mañana").getTime()).toBeNaN();
  });

  it("gives today's local date late at night, when UTC is already tomorrow", () => {
    expect(toDateInput(new Date("2026-07-01T01:30:00Z"))).toBe("2026-06-30");
  });

  it("every form that takes a date keeps the chosen day", () => {
    const date = "2026-06-01";
    const parsed = [
      movementSchema.parse({ type: "INGRESO", amount: "10", accountId: "a", date }),
      cobroSchema.parse({ accountId: "a", amount: 1000, description: "", date }),
      consumoPagoSchema.parse({ accountId: "a", description: "", date }),
      compraSchema.parse({
        proveedorId: "p",
        date,
        lines: [{ insumoId: "i", qty: "1", unitCost: "10" }],
      }),
    ];
    expect(parsed.map((p) => toDateInput(p.date))).toEqual([date, date, date, date]);
  });
});

describe("server startup", () => {
  it("moves a UTC host to the venue timezone", () => {
    process.env.TZ = "UTC";
    process.env.NEXT_RUNTIME = "nodejs";
    register();
    expect(new Date("2026-06-10T15:00").toISOString()).toBe("2026-06-10T18:00:00.000Z");
  });
});
