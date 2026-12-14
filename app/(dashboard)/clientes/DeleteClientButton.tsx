"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteClientAction } from "./actions";

export function DeleteClientButton({ id }: { id: string }) {
  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este cliente?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={({ approval }) => deleteClientAction(id, approval)}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
