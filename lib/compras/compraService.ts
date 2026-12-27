import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";
import type { MovementFormValues } from "@/lib/finanzas/schema";
import type { CompraValues } from "./schema";
import { computeCompraTotal } from "./calc";
import { parseCompraSort } from "./listFilters";
import { applyStockMovement } from "@/lib/stock/stockService";
import {
  ALREADY_REVERSED,
  assertClaimed,
  postReversal,
  rejectIfAlreadyPaid,
  type ReversalInput,
} from "@/lib/pagos/pagosService";
import type { AuditActors } from "@/lib/audit/actors";

// Record a purchase. Atomically: create the Compra + its lines, and raise each
// line's insumo stock by the purchased qty. The total is derived from the lines
// (never trusted from the client). Either everything commits or nothing does, so
// stock can never drift from the recorded lines.
//
// With `paidFromAccountId` ("Ya está pagada") the same transaction also posts
// the EGRESO and marks the compra paid, dated on the purchase date — exactly
// what settleCompraPayment would record later, minus the second step.
export async function createCompra(data: CompraValues) {
  const total = computeCompraTotal(data.lines);
  return prisma.$transaction(async (tx) => {
    const compra = await tx.compra.create({
      data: {
        proveedorId: data.proveedorId,
        date: data.date,
        notes: data.notes ?? null,
        total,
        lines: {
          create: data.lines.map((l) => ({
            insumoId: l.insumoId,
            qty: l.qty,
            unitCost: l.unitCost,
          })),
        },
      },
    });
    for (const l of data.lines) {
      await applyStockMovement(tx, {
        insumoId: l.insumoId,
        kind: "compra",
        delta: l.qty,
        compraId: compra.id,
      });
    }
    if (!data.paidFromAccountId) return compra;

    const [account, proveedor] = await Promise.all([
      tx.account.findUnique({ where: { id: data.paidFromAccountId } }),
      tx.proveedor.findUniqueOrThrow({ where: { id: data.proveedorId } }),
    ]);
    if (!account) throw new Error("Cuenta no encontrada");
    const movement = await tx.movement.create({
      data: {
        accountId: account.id,
        type: "EGRESO",
        amount: total,
        description: compraPaymentDescription(proveedor.name, data.lines.length),
        date: data.date,
      },
    });
    return tx.compra.update({
      where: { id: compra.id },
      data: { paid: true, paidAt: data.date, paidMovementId: movement.id },
    });
  });
}

function compraPaymentDescription(proveedorName: string, lineCount: number) {
  return `Compra ${proveedorName} — ${lineCount} insumo${lineCount !== 1 ? "s" : ""}`;
}

// Filtered + sorted + paginated list for the compras table. `q` matches the
// proveedor name; `paid` narrows by settlement state. Returns rows (with
// proveedor + line count) plus the total matching count for the pager.
export async function listComprasFiltered(opts: {
  q?: string;
  sort?: string;
  paid?: boolean;
  skip: number;
  take: number;
}) {
  const where: Prisma.CompraWhereInput = {
    ...(opts.q ? { proveedor: { name: { contains: opts.q } } } : {}),
    ...(opts.paid !== undefined ? { paid: opts.paid } : {}),
  };
  const { field, dir } = parseCompraSort(opts.sort);

  const [rows, total] = await Promise.all([
    prisma.compra.findMany({
      where,
      orderBy: { [field]: dir },
      skip: opts.skip,
      take: opts.take,
      include: { proveedor: true, _count: { select: { lines: true } } },
    }),
    prisma.compra.count({ where }),
  ]);
  return { rows, total };
}

export async function getCompra(id: string) {
  return prisma.compra.findUnique({
    where: { id },
    include: { proveedor: true, lines: { include: { insumo: true } } },
  });
}

// Delete an unpaid purchase, reversing the stock it had added. Paid purchases
// can't be deleted (their EGRESO movement already posted) — fix by editing the
// movement, not by erasing history. Throws if the compra is paid.
export async function deleteCompra(id: string) {
  return prisma.$transaction(async (tx) => {
    const compra = await tx.compra.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!compra) return;
    if (compra.paid) {
      throw new Error("No se puede eliminar una compra ya pagada");
    }
    for (const l of compra.lines) {
      // Units already used can't be returned: that would leave negative stock.
      const { count } = await tx.insumo.updateMany({
        where: { id: l.insumoId, stockQty: { gte: l.qty } },
        data: { stockQty: { decrement: l.qty } },
      });
      if (count === 0) {
        throw new Error("No se puede eliminar: parte de lo comprado ya se usó");
      }
    }
    await tx.compra.delete({ where: { id } }); // cascade removes lines
  });
}

// Purchases for the Pago a proveedores page: filter by settlement state, date
// range, and proveedor. Includes the proveedor + line count for display.
export async function getCompraPayments(opts: {
  from?: Date;
  to?: Date;
  proveedorId?: string;
  paid?: boolean;
}) {
  return prisma.compra.findMany({
    where: {
      ...(opts.proveedorId ? { proveedorId: opts.proveedorId } : {}),
      ...(opts.paid !== undefined ? { paid: opts.paid } : {}),
      date: {
        ...(opts.from ? { gte: opts.from } : {}),
        ...(opts.to ? { lte: opts.to } : {}),
      },
    },
    include: { proveedor: true, _count: { select: { lines: true } } },
    orderBy: { date: "asc" },
  });
}

// Settle a purchase atomically: mark it paid AND record the EGRESO movement in a
// single transaction (mirrors payProvider/payStaff). Either both commit or
// neither, so a compra is never marked paid without its cash-outflow movement.
export async function payCompra(compraId: string, movement: MovementFormValues) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.movement.create({ data: movement });
    assertClaimed(
      await tx.compra.updateMany({
        where: { id: compraId, paid: false },
        data: { paid: true, paidAt: new Date(), paidMovementId: created.id },
      }),
    );
    return created;
  });
}

// Settle a purchase from the Pago proveedores page. The amount is NEVER taken
// from the client — it is the compra's own stored total (itself derived from
// the lines). Guards against double payment: paying an already-paid compra
// would post a second EGRESO movement.
export async function settleCompraPayment(
  compraId: string,
  accountId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const compra = await prisma.compra.findUnique({
    where: { id: compraId },
    include: { proveedor: true, _count: { select: { lines: true } } },
  });
  if (!compra) return { ok: false, error: "Compra no encontrada" };
  if (compra.paid) return { ok: false, error: "Ya está pagada" };
  if (compra.total <= 0) return { ok: false, error: "El monto a pagar es cero" };

  const rejected = await rejectIfAlreadyPaid(() =>
    payCompra(compraId, {
      accountId,
      type: "EGRESO",
      amount: compra.total,
      description: compraPaymentDescription(compra.proveedor.name, compra._count.lines),
      date: new Date(),
      toAccountId: undefined,
      eventId: undefined,
    }),
  );
  return rejected ?? { ok: true };
}

// Reverse a settled purchase payment ("Anular pago"). Mirrors the prestador/
// staff reversals: keep the original EGRESO, post a compensating INGRESO, return
// the compra to unpaid, and snapshot the reversal in the append-only audit. The
// amount is the original movement's, never recomputed.
export async function reverseCompraPayment(
  compraId: string,
  reversal: ReversalInput,
  actors: AuditActors
): Promise<{ ok: true } | { ok: false; error: string }> {
  const compra = await prisma.compra.findUnique({
    where: { id: compraId },
    include: { proveedor: true, paidMovement: true },
  });
  if (!compra) return { ok: false, error: "Compra no encontrada" };
  if (!compra.paid) return { ok: false, error: "El pago no está registrado" };
  if (!compra.paidMovement) {
    return { ok: false, error: "No se encuentra el movimiento original del pago" };
  }

  const reversed = await postReversal({
    kind: "compra",
    movement: compra.paidMovement,
    entityName: compra.proveedor.name,
    eventId: null,
    eventName: null,
    description: `Reversión de pago — Compra ${compra.proveedor.name}`,
    originalPaidAt: compra.paidAt ?? compra.paidMovement.date,
    reversal,
    actors,
    clearLine: (tx) =>
      tx.compra.update({
        where: { id: compraId },
        data: { paid: false, paidAt: null, paidMovementId: null },
      }),
  });
  return reversed ? { ok: true } : ALREADY_REVERSED;
}
