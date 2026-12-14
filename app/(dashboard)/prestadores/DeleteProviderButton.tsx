"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteProviderAction } from "./actions";

export function DeleteProviderButton({ id }: { id: string }) {
  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este prestador?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={({ approval }) => deleteProviderAction(id, approval)}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
