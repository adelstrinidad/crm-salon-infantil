"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REVERSAL_REASONS,
  type ReversalReason,
} from "@/lib/pagos/reversalReasons";
import { anularPagoAction } from "@/app/(dashboard)/pagos/anular-actions";
import { anularCobroAction } from "@/app/(dashboard)/eventos/[id]/actions";
import { ApprovalFields, EMPTY_APPROVAL, isApprovalFilled } from "@/components/auth/ApprovalFields";
import type { ApprovalInput } from "@/lib/auth/schema";

type Props = {
  // One of the four payable kinds (event-provider | service | staff | compra),
  // or "cobro": then `id` is the INGRESO movement of a cobro of the event or of
  // its consumos bill.
  kind: string;
  id: string;
};

const REASON_ITEMS = Object.fromEntries(
  Object.entries(REVERSAL_REASONS).map(([k, v]) => [k, v.label]),
);

// The reversal form itself: reason (+ detail for "otro"), who authorizes and
// their approval code, then Confirmar / Cancelar. "stack" fits a table cell
// (one narrow column); "panel" lays the fields out in two columns for a wider
// container such as a dialog.
export function ReversalForm({
  kind,
  id,
  onDone,
  onCancel,
  layout = "stack",
}: Props & { onDone: () => void; onCancel: () => void; layout?: "stack" | "panel" }) {
  const isCobro = kind === "cobro";
  const [reason, setReason] = useState<ReversalReason>("error-monto");
  const [reasonText, setReasonText] = useState("");
  const [approval, setApproval] = useState<ApprovalInput>(EMPTY_APPROVAL);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle() {
    setLoading(true);
    setError(null);
    const detail = { ...approval, reason, reasonText: reason === "otro" ? reasonText : undefined };
    const result = isCobro
      ? await anularCobroAction({ movementId: id, ...detail })
      : await anularPagoAction({ kind, id, ...detail });
    setLoading(false);
    if (!result.ok) setError(result.error ?? "Error");
    else onDone();
  }

  const needsText = reason === "otro";
  const isPanel = layout === "panel";
  const labelClassName = isPanel ? undefined : "text-xs";
  const buttonSize = isPanel ? "default" : "xs";
  return (
    <div className={cn("flex flex-col gap-3", !isPanel && "gap-2 items-stretch max-w-xs")}>
      <div className={cn("grid gap-3", isPanel ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 gap-2")}>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`anular-motivo-${id}`} className={labelClassName}>
            Motivo
          </Label>
          <Select
            items={REASON_ITEMS}
            value={reason}
            onValueChange={(v) => setReason(v as ReversalReason)}
          >
            <SelectTrigger id={`anular-motivo-${id}`} aria-label="Motivo" className="w-full">
              <SelectValue placeholder="Motivo" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(REVERSAL_REASONS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {needsText && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`anular-detalle-${id}`} className={labelClassName}>
              Detalle
            </Label>
            <Input
              id={`anular-detalle-${id}`}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Motivo del ajuste"
            />
          </div>
        )}
        <ApprovalFields
          context={{ reversal: { kind, id } }}
          idPrefix={`anular-${id}`}
          value={approval}
          onChange={setApproval}
          labelClassName={labelClassName}
        />
      </div>
      <div className={cn("flex gap-2", isPanel && "sm:justify-end")}>
        <Button
          onClick={handle}
          disabled={loading || !isApprovalFilled(approval) || (needsText && !reasonText.trim())}
          variant="destructive"
          size={buttonSize}
          className={cn(!isPanel && "flex-1")}
        >
          {loading ? "…" : "Confirmar anulación"}
        </Button>
        <Button onClick={onCancel} variant="outline" size={buttonSize} className={cn(!isPanel && "flex-1")}>
          Cancelar
        </Button>
      </div>
      {error && <span className="text-sm text-destructive">{error}</span>}
    </div>
  );
}

// Reverse a settled payment — or a cobro — in place: expand → pick a reason →
// pick who authorizes + their approval code → Confirmar. Gated by an approval
// code (the reversal moves money). On success the row re-renders via the
// action's revalidate.
export function AnularPagoButton({ kind, id }: Props) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} variant="ghost" size="xs">
        {kind === "cobro" ? "Anular cobro" : "Anular pago"}
      </Button>
    );
  }
  return <ReversalForm kind={kind} id={id} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />;
}
