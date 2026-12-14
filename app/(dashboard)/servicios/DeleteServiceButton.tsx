"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteServiceAction } from "./actions";

export function DeleteServiceButton({ id }: { id: string }) {
  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este servicio?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={({ approval }) => deleteServiceAction(id, approval)}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
