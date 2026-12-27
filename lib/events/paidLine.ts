// A paid line is settled: changing or removing it would leave the payment
// without its cost, and re-adding it would let it be paid twice.
export class PaidLineError extends Error {
  constructor() {
    super("Ya está pagado: anulá el pago antes de cambiarlo o quitarlo");
    this.name = "PaidLineError";
  }
}

export function assertUnpaid(line: { paid: boolean } | null) {
  if (line?.paid) throw new PaidLineError();
}
