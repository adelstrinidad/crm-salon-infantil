"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  insumoQuickFormInputSchema,
  INSUMO_UNITS,
  INSUMO_UNIT_LABELS,
  type InsumoQuickFormInput,
} from "@/lib/insumos/schema";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CreateOptionResult } from "./NuevoProveedorModal";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (insumo: { id: string; name: string }) => void;
  createInsumo: (data: InsumoQuickFormInput) => Promise<CreateOptionResult>;
};

const DEFAULTS: InsumoQuickFormInput = {
  name: "",
  unit: "unidad",
  minStock: 0,
  eventPrice: "0",
  notes: "",
};

// "Nuevo insumo" from the purchase form. No stock field on purpose: the insumo
// starts at 0 and this purchase is what brings its units in.
export function NuevoInsumoModal({ open, onClose, onCreated, createInsumo }: Props) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<InsumoQuickFormInput>({
    resolver: zodResolver(insumoQuickFormInputSchema),
    defaultValues: DEFAULTS,
  });

  const unit = useWatch({ control, name: "unit" });

  const handleClose = () => {
    reset(DEFAULTS);
    setServerError(null);
    onClose();
  };

  const submit = handleSubmit(async (data) => {
    setServerError(null);
    const result = await createInsumo(data);
    if (result.ok) {
      reset(DEFAULTS);
      onCreated(result.created);
    } else {
      setServerError(result.error);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo insumo</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="ni-name">Nombre *</Label>
            <Input id="ni-name" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Unidad</Label>
              <div className="w-full">
                <input type="hidden" {...register("unit")} />
                <Select
                  items={INSUMO_UNIT_LABELS}
                  value={unit}
                  onValueChange={(v) =>
                    setValue("unit", v as InsumoQuickFormInput["unit"], {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger className="w-full" aria-label="Unidad">
                    <SelectValue placeholder="Seleccionar…" />
                  </SelectTrigger>
                  <SelectContent>
                    {INSUMO_UNITS.map((u) => (
                      <SelectItem key={u} value={u}>
                        {INSUMO_UNIT_LABELS[u]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ni-minStock">Stock mínimo</Label>
              <Input
                id="ni-minStock"
                type="number"
                min="0"
                step="1"
                {...register("minStock", { valueAsNumber: true })}
              />
              {errors.minStock && <p className="text-xs text-destructive">{errors.minStock.message}</p>}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ni-eventPrice">Precio evento ($)</Label>
            <Input id="ni-eventPrice" type="number" min="0" step="0.01" {...register("eventPrice")} />
            {errors.eventPrice && <p className="text-xs text-destructive">{errors.eventPrice.message}</p>}
          </div>
          <p className="text-xs text-muted-foreground">El stock arranca en 0 y lo suma esta compra.</p>

          {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}

          <div className="flex gap-3 pt-2">
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Crear insumo"}
            </Button>
            <Button type="button" variant="outline" className="flex-1" onClick={handleClose}>
              Cancelar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
