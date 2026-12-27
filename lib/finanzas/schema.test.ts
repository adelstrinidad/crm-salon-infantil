import { describe, it, expect } from "vitest";
import {
  movementFormInputSchema,
  movementSchema,
  accountFormInputSchema,
  MovementType,
  MOVEMENT_SIGN,
} from "./schema";

// Validation + transform for the movement form. movementFormInputSchema is what
// the HTML form sends (amount/date as strings); movementSchema transforms those
// into the typed values the service stores (amount → cents, date → Date).

const validInput = {
  accountId: "acc_1",
  type: MovementType.INGRESO,
  amount: "1500",
  date: "2026-06-01",
};

describe("accountFormInputSchema", () => {
  it("accepts a named account", () => {
    expect(accountFormInputSchema.safeParse({ name: "Caja" }).success).toBe(true);
  });

  it("rejects an empty name", () => {
    const r = accountFormInputSchema.safeParse({ name: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("El nombre es requerido");
  });
});

describe("movementFormInputSchema", () => {
  it("accepts a valid movement", () => {
    expect(movementFormInputSchema.safeParse(validInput).success).toBe(true);
  });

  it("rejects a missing accountId", () => {
    expect(movementFormInputSchema.safeParse({ ...validInput, accountId: "" }).success).toBe(false);
  });

  it("rejects a missing date", () => {
    expect(movementFormInputSchema.safeParse({ ...validInput, date: "" }).success).toBe(false);
  });

  it("rejects an invalid movement type", () => {
    expect(movementFormInputSchema.safeParse({ ...validInput, type: "FOO" }).success).toBe(false);
  });
});

describe("movementSchema (transform)", () => {
  it("converts the amount string (pesos) to integer cents", () => {
    const r = movementSchema.safeParse(validInput);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.amount).toBe(150000); // 1500 pesos → 150000 cents
  });

  it("converts the date string to a Date", () => {
    const r = movementSchema.safeParse(validInput);
    expect(r.success && r.data.date).toBeInstanceOf(Date);
  });

  it("normalizes empty optional ids to undefined", () => {
    const r = movementSchema.safeParse({ ...validInput, toAccountId: "", eventId: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.toAccountId).toBeNull(); // null, so an edit clears it
      expect(r.data.eventId).toBeUndefined();
    }
  });
});

describe("MOVEMENT_SIGN", () => {
  it("has a sign for every movement type", () => {
    for (const type of Object.values(MovementType)) {
      expect(MOVEMENT_SIGN[type], `sign for ${type}`).toBeDefined();
    }
  });

  it("marks INGRESO/ARQUEO as +1 and the rest as -1", () => {
    expect(MOVEMENT_SIGN.INGRESO).toBe(1);
    expect(MOVEMENT_SIGN.ARQUEO).toBe(1);
    expect(MOVEMENT_SIGN.EGRESO).toBe(-1);
    expect(MOVEMENT_SIGN.INVERSION).toBe(-1);
    expect(MOVEMENT_SIGN.RETIRO).toBe(-1);
    expect(MOVEMENT_SIGN.TRANSFERENCIA).toBe(-1);
  });
});

describe("movementFormInputSchema (amount)", () => {
  const amountError = (type: MovementType, amount: string) => {
    const r = movementFormInputSchema.safeParse({ ...validInput, type, amount });
    if (r.success) return null;
    const issue = r.error.issues.find((i) => i.path[0] === "amount");
    return issue?.message ?? null;
  };

  it("requires a positive amount for money-moving types", () => {
    expect(amountError(MovementType.EGRESO, "")).toBe("Monto requerido");
    expect(amountError(MovementType.EGRESO, "0")).toBe("Debe ser mayor a 0");
    expect(amountError(MovementType.INGRESO, "-10")).toBe("No puede ser negativo");
    expect(amountError(MovementType.TRANSFERENCIA, "1.234")).toBe("Monto inválido (hasta 2 decimales)");
    expect(amountError(MovementType.RETIRO, "250.5")).toBeNull();
  });

  it("lets an ARQUEO be negative but not zero", () => {
    expect(amountError(MovementType.ARQUEO, "-150")).toBeNull();
    expect(amountError(MovementType.ARQUEO, "0")).toBe("No puede ser 0");
    expect(amountError(MovementType.ARQUEO, "")).toBe("Monto requerido");
  });
});

describe("movementSchema (transfer destination)", () => {
  const transfer = { accountId: "a", type: "TRANSFERENCIA", amount: "100", date: "2026-06-01" };
  const issues = (input: object) => {
    const r = movementSchema.safeParse(input);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  };

  it("requires a destination, or the money would vanish", () => {
    expect(issues(transfer)).toEqual(["toAccountId: Elegí la cuenta destino"]);
    expect(issues({ ...transfer, toAccountId: "" })).toEqual(["toAccountId: Elegí la cuenta destino"]);
  });

  it("refuses the source account as destination", () => {
    expect(issues({ ...transfer, toAccountId: "a" })).toEqual([
      "toAccountId: La cuenta destino debe ser distinta de la de origen",
    ]);
  });

  it("keeps the destination of a valid transfer", () => {
    expect(movementSchema.parse({ ...transfer, toAccountId: "b" }).toAccountId).toBe("b");
  });

  it.each(["INGRESO", "EGRESO", "ARQUEO", "INVERSION", "RETIRO"])(
    "drops a leftover destination from a %s, or a second account would be credited",
    (type) => {
      expect(movementSchema.parse({ ...transfer, type, toAccountId: "b" }).toAccountId).toBeNull();
    },
  );
});
