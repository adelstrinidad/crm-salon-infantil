"use client";

import { useState } from "react";
import { ReversalForm } from "@/components/pagos/AnularPagoButton";
// "Ver detalle" for the event's Movimientos card: the full movement table lives
// here in a themed dialog so the card itself only shows a summary. Rows are
// precomputed server-side (account name flattened, running "Acumulado" already
// resolved) so this component stays presentational.
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { signTone } from "@/components/ui/money";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export type MovimientoRow = {
  id: string;
  date: string; // ISO; formatted here
  description: string | null;
  accountName: string;
  type: string;
  amount: number; // cents
  acumulado: number | null; // running cobrado; null for non-counting rows
  isConsumo: boolean; // payment of the consumos bill: income outside the price
  status: "anulado" | "anulacion" | null; // annulled original, or the compensating row
  canAnular: boolean; // a live cobro the viewer may annul
};

const STATUS_LABEL = { anulado: "Anulado", anulacion: "Anulación" } as const;

export function MovimientosDetailModal({ rows }: { rows: MovimientoRow[] }) {
  const anyAction = rows.some((r) => r.canAnular);
  // The cobro being annulled: its form opens under the table, full width, so
  // the table keeps its columns.
  const [anulandoId, setAnulandoId] = useState<string | null>(null);
  const anulando = rows.find((r) => r.id === anulandoId && r.canAnular) ?? null;
  return (
    <Dialog onOpenChange={(open) => !open && setAnulandoId(null)}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" aria-label="Ver detalle de movimientos">
            Ver detalle
          </Button>
        }
      />
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Movimientos del evento</DialogTitle>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground uppercase text-xs">
              <tr>
                <th className="px-3 py-2 text-left">Fecha</th>
                <th className="px-3 py-2 text-left">Descripción</th>
                <th className="px-3 py-2 text-left">Cuenta</th>
                <th className="px-3 py-2 text-left">Tipo</th>
                <th className="px-3 py-2 text-right">Monto</th>
                <th className="px-3 py-2 text-right">Acumulado</th>
                {anyAction && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((m) => {
                const tone = signTone(m.type === "INGRESO" ? 1 : -1);
                return (
                  <tr
                    key={m.id}
                    className={cn("hover:bg-muted/40 transition-colors", m.id === anulandoId && "bg-muted/60")}
                  >
                    <td className="px-3 py-2 whitespace-nowrap">
                      {new Date(m.date).toLocaleDateString("es-AR")}
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn(m.status === "anulado" && "line-through text-muted-foreground")}>
                        {m.description ?? "—"}
                      </span>
                      {m.status && (
                        <span className="ml-2 inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                          {STATUS_LABEL[m.status]}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{m.accountName}</td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          tone === "success"
                            ? "bg-success/10 text-success border-success/20"
                            : "bg-loss/10 text-loss border-loss/20",
                        )}
                      >
                        {m.type}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-medium">{formatMoney(m.amount)}</td>
                    <td className="px-3 py-2 text-right text-muted-foreground">
                      {m.acumulado !== null ? formatMoney(m.acumulado) : m.isConsumo ? "Consumos" : "—"}
                    </td>
                    {anyAction && (
                      <td className="px-3 py-2 text-right">
                        {m.canAnular && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setAnulandoId(m.id)}
                            disabled={m.id === anulandoId}
                          >
                            Anular cobro
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {anulando && (
          <section
            aria-label="Anular cobro"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3"
          >
            <p className="text-sm">
              <span className="font-medium">Anular cobro:</span> {anulando.description ?? "—"} ·{" "}
              <span className="font-medium">{formatMoney(anulando.amount)}</span>
            </p>
            <ReversalForm
              key={anulando.id}
              kind="cobro"
              id={anulando.id}
              layout="panel"
              onDone={() => setAnulandoId(null)}
              onCancel={() => setAnulandoId(null)}
            />
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
