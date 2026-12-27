"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { addServiceAction, removeServiceAction } from "@/app/(dashboard)/eventos/[id]/services-actions";
import { SectionTitle } from "@/components/ui/section-title";
import { formatMoney } from "@/lib/money";
import { useAutosave } from "@/components/eventos/autosave";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ServiceLine = {
  serviceId: string;
  qty: number;
  service: { name: string; cost: number; price: number };
};

type AvailableService = { id: string; name: string; cost: number; price: number };

type Props = {
  eventId: string;
  lines: ServiceLine[];
  available: AvailableService[];
  // Costs and margins are the owner's ("ver.costos"). When false the page also
  // sends no cost data at all, so hiding here is just the matching layout.
  showCosts?: boolean;
};

export function EventServicePicker({ eventId, lines, available, showCosts = true }: Props) {
  const [selectedId, setSelectedId] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { run: autosaveRun } = useAutosave();

  const attachedIds = new Set(lines.map((l) => l.serviceId));
  const unattached = available.filter((s) => !attachedIds.has(s.id));

  async function handleAdd() {
    if (!selectedId) return;
    setBusy(true);
    const res = await autosaveRun(() => addServiceAction(eventId, selectedId, qty));
    setError(res.ok ? null : (res.error ?? "Error"));
    if (res.ok) {
      setSelectedId("");
      setQty(1);
    }
    setBusy(false);
  }

  async function handleRemove(serviceId: string) {
    setBusy(true);
    const res = await autosaveRun(() => removeServiceAction(eventId, serviceId));
    setError(res.ok ? null : (res.error ?? "Error"));
    setBusy(false);
  }

  const totalCost = lines.reduce((s, l) => s + l.service.cost * l.qty, 0);
  const totalPrice = lines.reduce((s, l) => s + l.service.price * l.qty, 0);

  return (
    <div className="space-y-4">
      <SectionTitle>Servicios del evento</SectionTitle>

      {error && <p className="text-sm text-destructive font-medium">{error}</p>}

      {lines.length > 0 ? (
        <table className="w-full text-sm mb-2 border border-border">
          <thead>
            <tr className="border-b text-left">
              <th className="py-1 pr-4">Servicio</th>
              <th className="py-1 pr-4">Cant.</th>
              {showCosts && <th className="py-1 pr-4">Costo</th>}
              <th className="py-1 pr-4">Precio</th>
              <th className="py-1"></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.serviceId} className="border-b">
                <td className="py-1 pr-4">{l.service.name}</td>
                <td className="py-1 pr-4">{l.qty}</td>
                {showCosts && <td className="py-1 pr-4">{formatMoney(l.service.cost * l.qty)}</td>}
                <td className="py-1 pr-4">{formatMoney(l.service.price * l.qty)}</td>
                <td className="py-1">
                  <button
                    onClick={() => handleRemove(l.serviceId)}
                    disabled={busy}
                    className="text-destructive hover:underline text-xs"
                  >
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
            <tr className="font-medium">
              <td colSpan={2} className="pt-2">Total</td>
              {showCosts && <td className="pt-2 pr-4">{formatMoney(totalCost)}</td>}
              <td className="pt-2 pr-4">{formatMoney(totalPrice)}</td>
              <td />
            </tr>
            {showCosts && (
            <tr className="text-sm text-muted-foreground">
              <td colSpan={2} />
              <td colSpan={2} className="pb-1">
                Ganancia: {formatMoney(totalPrice - totalCost)}
              </td>
              <td />
            </tr>
            )}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted-foreground">Sin servicios asignados.</p>
      )}

      {unattached.length > 0 && (
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium">Agregar servicio</label>
            <Select
              items={Object.fromEntries(unattached.map((s) => [s.id, `${s.name} (${formatMoney(s.price)})`]))}
              value={selectedId}
              onValueChange={(v) => setSelectedId((v as string) ?? "")}
            >
              <SelectTrigger className="w-full" aria-label="Agregar servicio">
                <SelectValue placeholder="Seleccionar…" />
              </SelectTrigger>
              <SelectContent>
                {unattached.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({formatMoney(s.price)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-20">
            <label className="mb-1 block text-sm font-medium">Cant.</label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="h-9 w-full rounded-md border bg-card px-3 text-sm"
            />
          </div>
          <Button onClick={handleAdd} disabled={busy || !selectedId} aria-label="Agregar servicio">
            Agregar
          </Button>
        </div>
      )}
    </div>
  );
}
