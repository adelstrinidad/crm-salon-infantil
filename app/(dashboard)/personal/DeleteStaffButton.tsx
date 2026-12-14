"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteStaffAction } from "./actions";

export function DeleteStaffButton({ id }: { id: string }) {
  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este empleado?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={({ approval }) => deleteStaffAction(id, approval)}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
