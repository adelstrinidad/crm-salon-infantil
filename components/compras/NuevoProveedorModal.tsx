"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { proveedorSchema, type ProveedorFormValues } from "@/lib/proveedores/schema";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Created = { id: string; name: string };
export type CreateOptionResult = { ok: true; created: Created } | { ok: false; error: string };

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (proveedor: Created) => void;
  createProveedor: (data: ProveedorFormValues) => Promise<CreateOptionResult>;
};

// "Nuevo proveedor" from the purchase form: register a supplier without leaving
// the purchase being loaded. The full record can be completed later in Proveedores.
export function NuevoProveedorModal({ open, onClose, onCreated, createProveedor }: Props) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProveedorFormValues>({
    resolver: zodResolver(proveedorSchema),
    defaultValues: { name: "", phone: "", email: "", description: "" },
  });

  const handleClose = () => {
    reset();
    setServerError(null);
    onClose();
  };

  const submit = handleSubmit(async (data) => {
    setServerError(null);
    const result = await createProveedor(data);
    if (result.ok) {
      reset();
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
          <DialogTitle>Nuevo proveedor</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="np-name">Nombre *</Label>
            <Input id="np-name" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label htmlFor="np-phone">Teléfono</Label>
              <Input id="np-phone" {...register("phone")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="np-email">Correo electrónico</Label>
              <Input id="np-email" type="email" {...register("email")} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="np-description">Descripción</Label>
            <Input id="np-description" {...register("description")} placeholder="Opcional" />
          </div>

          {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}

          <div className="flex gap-3 pt-2">
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Crear proveedor"}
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
