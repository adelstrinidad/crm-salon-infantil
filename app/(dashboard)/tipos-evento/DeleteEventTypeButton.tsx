"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteEventTypeAction } from "./actions";

export function DeleteEventTypeButton({ id }: { id: string }) {
  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este tipo de evento?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={({ approval }) => deleteEventTypeAction(id, approval)}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
