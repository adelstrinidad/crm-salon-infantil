import Link from "next/link";
import { movementLock } from "@/lib/finanzas/movementLock";
import { listMovementsFiltered, listAccounts } from "@/lib/finanzas/finanzasService";
import { MOVEMENT_TYPE_LABELS, MovementType, MOVEMENT_SIGN } from "@/lib/finanzas/schema";
import { buttonVariants, Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Money, signTone } from "@/components/ui/money";
import { Pager } from "@/components/ui/pager";
import { parsePage, buildPaginated } from "@/lib/pagination";
import { formatMoney } from "@/lib/money";
import { SelectFilter } from "@/components/ui/select-filter";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { DeleteMovementButton } from "../DeleteMovementButton";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowLeftRight } from "lucide-react";

type Props = {
  searchParams: Promise<{
    from?: string;
    to?: string;
    accountId?: string;
    type?: string;
    q?: string;
    page?: string;
  }>;
};

function localDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default async function MovimientosPage({ searchParams }: Props) {
  const params = await searchParams;

  const now = new Date();
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const defaultTo = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  const from = params.from ? new Date(params.from + "T00:00:00") : defaultFrom;
  const to = params.to ? new Date(params.to + "T23:59:59") : defaultTo;

  const pageParams = parsePage(params.page);

  const [movementsResult, accounts] = await Promise.all([
    listMovementsFiltered({
      from,
      to,
      accountId: params.accountId || undefined,
      type: params.type || undefined,
      q: params.q?.trim() || undefined,
      skip: pageParams.skip,
      take: pageParams.take,
    }),
    listAccounts(),
  ]);

  const { rows: movements, total, totalIngreso, totalEgreso } = movementsResult;
  const { page, pageCount } = buildPaginated(movements, total, pageParams);

  const fmt = formatMoney;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Movimientos"
        action={
          <Link href="/finanzas/movimientos/nuevo" className={cn(buttonVariants())}>
            + Movimiento
          </Link>
        }
      />

      {/* Filters */}
      <Card className="p-4">
        <form method="GET" className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 w-full sm:w-40">
            <label className="text-sm font-medium">Desde</label>
            <Input type="date" name="from" defaultValue={localDate(from)} />
          </div>
          <div className="space-y-1 w-full sm:w-40">
            <label className="text-sm font-medium">Hasta</label>
            <Input type="date" name="to" defaultValue={localDate(to)} />
          </div>
          <div className="space-y-1 w-full sm:w-44">
            <label className="text-sm font-medium">Cuenta</label>
            <SelectFilter
              name="accountId"
              defaultValue={params.accountId ?? ""}
              allLabel="Todas"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
          </div>
          <div className="space-y-1 w-full sm:w-44">
            <label className="text-sm font-medium">Tipo</label>
            <SelectFilter
              name="type"
              defaultValue={params.type ?? ""}
              allLabel="Todos"
              options={Object.values(MovementType).map((t) => ({ value: t, label: MOVEMENT_TYPE_LABELS[t] }))}
            />
          </div>
          <div className="space-y-1 w-full sm:w-56">
            <label className="text-sm font-medium" htmlFor="q">
              Buscar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="q"
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Descripción…"
                className="pl-9"
              />
            </div>
          </div>
          <Button type="submit">Filtrar</Button>
          <Link href="/finanzas/movimientos" className={cn(buttonVariants({ variant: "outline" }))}>
            Limpiar
          </Link>
        </form>
      </Card>

      {/* Summary row */}
      {total > 0 && (
        <div className="flex gap-6 text-sm px-1">
          <span>
            <span className="text-muted-foreground">Ingresos: </span>
            <Money tone="success" className="font-medium">{fmt(totalIngreso)}</Money>
          </span>
          <span>
            <span className="text-muted-foreground">Egresos: </span>
            <Money tone="loss" className="font-medium">{fmt(totalEgreso)}</Money>
          </span>
          <span>
            <span className="text-muted-foreground">Neto: </span>
            <Money value={totalIngreso - totalEgreso} signed className="font-medium">
              {fmt(totalIngreso - totalEgreso)}
            </Money>
          </span>
          <span className="text-muted-foreground">{total} movimiento{total !== 1 ? "s" : ""}</span>
        </div>
      )}

      {/* Table */}
      {movements.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Sin movimientos en el período"
          description="Probá con otro rango de fechas o registrá un movimiento nuevo."
          action={
            <Link href="/finanzas/movimientos/nuevo" className={cn(buttonVariants())}>
              + Movimiento
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground uppercase text-xs">
              <tr>
                <th className="px-4 py-3 text-left">Fecha</th>
                <th className="px-4 py-3 text-left">Tipo</th>
                <th className="px-4 py-3 text-left">Descripción</th>
                <th className="px-4 py-3 text-left">Cuenta</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {movements.map((m) => {
                const sign = MOVEMENT_SIGN[m.type as keyof typeof MOVEMENT_SIGN];
                const tone = signTone(sign);
                const lock = movementLock(m);
                return (
                  <tr key={m.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">
                      {new Date(m.date).toLocaleDateString("es-AR")}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          tone === "success"
                            ? "bg-success/10 text-success border-success/20"
                            : "bg-loss/10 text-loss border-loss/20",
                        )}
                      >
                        {MOVEMENT_TYPE_LABELS[m.type as keyof typeof MOVEMENT_TYPE_LABELS]}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{m.description ?? "—"}</td>
                    <td className="px-4 py-2">{m.account.name}</td>
                    <td className="px-4 py-2 text-right">
                      <Money tone={tone} className="font-medium">
                        {sign > 0 ? "+" : "−"}{fmt(m.amount)}
                      </Money>
                    </td>
                    <td className="px-4 py-2">
                      {lock.locked ? (
                        // Written by a cobro or a pago: fixed by annulling it at its origin.
                        <div className="flex items-center gap-2 justify-end text-xs text-muted-foreground whitespace-nowrap">
                          <span>{lock.reason}</span>
                          {m.event && (
                            <Link href={`/eventos/${m.event.id}`} className="underline hover:text-foreground">
                              {m.event.name}
                            </Link>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 justify-end">
                          <Link
                            href={`/finanzas/movimientos/${m.id}/editar`}
                            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                          >
                            Editar
                          </Link>
                          <DeleteMovementButton id={m.id} redirectTo="/finanzas/movimientos" />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && (
        <Pager
          page={page}
          pageCount={pageCount}
          total={total}
          basePath="/finanzas/movimientos"
          query={{
            from: params.from,
            to: params.to,
            accountId: params.accountId,
            type: params.type,
            q: params.q,
          }}
        />
      )}
    </div>
  );
}
