"use client";

import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { compraFormInputSchema, type CompraFormInput } from "@/lib/compras/schema";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Money } from "@/components/ui/money";
import { parsePesosToCents, formatMoney } from "@/lib/money";
import { computeCompraTotal } from "@/lib/compras/calc";
import { cn } from "@/lib/utils";
import type { ProveedorFormValues } from "@/lib/proveedores/schema";
import type { InsumoQuickFormInput } from "@/lib/insumos/schema";
import { NuevoProveedorModal, type CreateOptionResult } from "./NuevoProveedorModal";
import { NuevoInsumoModal } from "./NuevoInsumoModal";

type Option = { id: string; name: string };

type Props = {
  onSubmit: (data: CompraFormInput) => Promise<{ ok: boolean; error?: string }>;
  proveedores: Option[];
  insumos: Option[];
  // Inline "Nuevo proveedor" / "Nuevo insumo": register one without leaving
  // (and losing) the purchase being loaded.
  createProveedor: (data: ProveedorFormValues) => Promise<CreateOptionResult>;
  createInsumo: (data: InsumoQuickFormInput) => Promise<CreateOptionResult>;
  // Accounts for "Ya está pagada" (record + pay in one step).
  accounts: Option[];
  cancelHref?: string;
};

const todayLocal = () => {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, "es");

export function CompraForm({
  onSubmit,
  proveedores: initialProveedores,
  insumos: initialInsumos,
  createProveedor,
  createInsumo,
  accounts,
  cancelHref = "/compras",
}: Props) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [proveedores, setProveedores] = useState<Option[]>(initialProveedores);
  const [insumos, setInsumos] = useState<Option[]>(initialInsumos);
  const [showNuevoProveedor, setShowNuevoProveedor] = useState(false);
  const [showNuevoInsumo, setShowNuevoInsumo] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CompraFormInput>({
    resolver: zodResolver(compraFormInputSchema),
    defaultValues: {
      proveedorId: "",
      date: todayLocal(),
      notes: "",
      lines: [{ insumoId: "", qty: "1", unitCost: "" }],
      alreadyPaid: false,
      paidAccountId: "",
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "lines" });

  const watchLines = watch("lines");
  const watchProveedor = watch("proveedorId");
  const watchAlreadyPaid = watch("alreadyPaid");
  const watchPaidAccount = watch("paidAccountId");

  // Live preview in cents from the raw string inputs.
  const totalCents = computeCompraTotal(
    (watchLines ?? []).map((l) => ({
      qty: Number.parseInt(l.qty || "0", 10) || 0,
      unitCost: parsePesosToCents(l.unitCost),
    })),
  );

  const handleProveedorCreated = (p: Option) => {
    setProveedores((prev) => [...prev, p].sort(byName));
    setValue("proveedorId", p.id, { shouldValidate: true });
    setShowNuevoProveedor(false);
  };

  // The new insumo goes into the first line still without one; if every line
  // is taken, it gets a line of its own.
  const handleInsumoCreated = (insumo: Option) => {
    setInsumos((prev) => [...prev, insumo].sort(byName));
    const emptyIndex = (watchLines ?? []).findIndex((l) => !l.insumoId);
    if (emptyIndex >= 0) {
      setValue(`lines.${emptyIndex}.insumoId` as const, insumo.id, { shouldValidate: true });
    } else {
      append({ insumoId: insumo.id, qty: "1", unitCost: "" });
    }
    setShowNuevoInsumo(false);
  };

  const submit = handleSubmit(async (data) => {
    setServerError(null);
    const result = await onSubmit(data);
    if (result.ok) {
      router.push(cancelHref);
      router.refresh();
    } else {
      setServerError(result.error ?? "Error al guardar");
    }
  });

  return (
    <>
    <form onSubmit={submit} noValidate className="space-y-6 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label htmlFor="proveedorId">Proveedor *</Label>
          {/* The "Nuevo" button sits beside the select (same h-9), not in the
              label row, so this column's control lines up with Fecha. */}
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <input type="hidden" {...register("proveedorId")} />
              <Select
                items={Object.fromEntries(proveedores.map((p) => [p.id, p.name]))}
                value={watchProveedor ?? ""}
                onValueChange={(v) => setValue("proveedorId", v as string, { shouldValidate: true })}
              >
                <SelectTrigger className="w-full" aria-label="Proveedor">
                  <SelectValue placeholder="Seleccionar…" />
                </SelectTrigger>
                <SelectContent>
                  {proveedores.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              aria-label="Nuevo proveedor"
              onClick={() => setShowNuevoProveedor(true)}
            >
              <Plus className="size-4" />
              Nuevo
            </Button>
          </div>
          {errors.proveedorId && <p className="text-sm text-destructive">{errors.proveedorId.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="date">Fecha *</Label>
          <Input id="date" type="date" {...register("date")} />
          {errors.date && <p className="text-sm text-destructive">{errors.date.message}</p>}
        </div>
      </div>

      {/* Line items */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Insumos comprados *</Label>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowNuevoInsumo(true)}>
              <Plus className="size-4" />
              Nuevo insumo
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ insumoId: "", qty: "1", unitCost: "" })}
            >
              <Plus className="size-4" />
              Agregar línea
            </Button>
          </div>
        </div>

        {errors.lines?.message && <p className="text-sm text-destructive">{errors.lines.message}</p>}

        <div className="space-y-3">
          {fields.map((field, i) => (
            <div
              key={field.id}
              className="grid grid-cols-1 sm:grid-cols-[1fr_5rem_8rem_auto] gap-2 sm:items-start rounded-lg border border-border bg-card p-3"
            >
              <div className="space-y-1">
                <Label htmlFor={`lines.${i}.insumoId`} className="text-xs">Insumo</Label>
                <div className="w-full">
                  <input type="hidden" {...register(`lines.${i}.insumoId` as const)} />
                  <Select
                    items={Object.fromEntries(insumos.map((s) => [s.id, s.name]))}
                    value={watch(`lines.${i}.insumoId`) ?? ""}
                    onValueChange={(v) =>
                      setValue(`lines.${i}.insumoId` as const, v as string, { shouldValidate: true })
                    }
                  >
                    <SelectTrigger className="w-full" aria-label={`Insumo línea ${i + 1}`}>
                      <SelectValue placeholder="Seleccionar…" />
                    </SelectTrigger>
                    <SelectContent>
                      {insumos.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {errors.lines?.[i]?.insumoId && (
                  <p className="text-xs text-destructive">{errors.lines[i]?.insumoId?.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`lines.${i}.qty`} className="text-xs">Cantidad</Label>
                <Input
                  id={`lines.${i}.qty`}
                  type="number"
                  min="1"
                  step="1"
                  {...register(`lines.${i}.qty` as const)}
                />
                {errors.lines?.[i]?.qty && (
                  <p className="text-xs text-destructive">{errors.lines[i]?.qty?.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`lines.${i}.unitCost`} className="text-xs">Costo unit. ($)</Label>
                <Input
                  id={`lines.${i}.unitCost`}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  {...register(`lines.${i}.unitCost` as const)}
                />
                {errors.lines?.[i]?.unitCost && (
                  <p className="text-xs text-destructive">{errors.lines[i]?.unitCost?.message}</p>
                )}
              </div>

              {/* Top-aligned like the fields (an error under one field must not
                  shift the others): a label-height spacer keeps the button on
                  the control row, centered on its h-9. */}
              <div className="space-y-1">
                <span aria-hidden className="hidden sm:block text-xs leading-none invisible">
                  &nbsp;
                </span>
                <div className="flex h-9 items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar línea ${i + 1}`}
                    disabled={fields.length === 1}
                    onClick={() => remove(i)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 text-sm">
          <span className="text-muted-foreground">Total:</span>
          <Money className="font-semibold">{formatMoney(totalCents)}</Money>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="notes">Notas</Label>
        <Input id="notes" {...register("notes")} placeholder="Opcional" />
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            {...register("alreadyPaid")}
            disabled={accounts.length === 0}
            className="size-4 rounded border-input"
          />
          Ya está pagada
        </label>
        <p className="text-xs text-muted-foreground">
          {accounts.length === 0
            ? "Para registrarla pagada primero creá una cuenta en Finanzas. Si no, queda Pendiente."
            : "Registra también el egreso por el total en la cuenta elegida. Si no, queda Pendiente y se paga desde Pago proveedores."}
        </p>
        {watchAlreadyPaid && (
          <div className="space-y-1 sm:max-w-xs">
            <Label htmlFor="paidAccountId">Cuenta del pago *</Label>
            <div>
              <input type="hidden" {...register("paidAccountId")} />
              <Select
                items={Object.fromEntries(accounts.map((a) => [a.id, a.name]))}
                value={watchPaidAccount ?? ""}
                onValueChange={(v) => setValue("paidAccountId", v as string, { shouldValidate: true })}
              >
                <SelectTrigger className="w-full" aria-label="Cuenta del pago">
                  <SelectValue placeholder="Seleccionar…" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {errors.paidAccountId && <p className="text-sm text-destructive">{errors.paidAccountId.message}</p>}
          </div>
        )}
      </div>

      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}

      <div className="flex gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Guardando…" : "Registrar compra"}
        </Button>
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "outline" }))}>
          Cancelar
        </Link>
      </div>
    </form>

    {/* Outside the purchase <form>: a portal still bubbles React events up its
        tree, so a nested modal form would also submit the purchase. */}
    <NuevoProveedorModal
      open={showNuevoProveedor}
      onClose={() => setShowNuevoProveedor(false)}
      onCreated={handleProveedorCreated}
      createProveedor={createProveedor}
    />
    <NuevoInsumoModal
      open={showNuevoInsumo}
      onClose={() => setShowNuevoInsumo(false)}
      onCreated={handleInsumoCreated}
      createInsumo={createInsumo}
    />
    </>
  );
}
