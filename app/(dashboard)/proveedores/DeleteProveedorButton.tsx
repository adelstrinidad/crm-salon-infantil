"use client";

import { useRouter } from "next/navigation";
import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteProveedorAction } from "./actions";

export function DeleteProveedorButton({ id }: { id: string }) {
  const router = useRouter();

  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este proveedor?"
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={async ({ approval }) => {
        const result = await deleteProveedorAction(id, approval);
        if (result.ok) {
          router.push("/proveedores");
          router.refresh();
        }
        return result;
      }}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
