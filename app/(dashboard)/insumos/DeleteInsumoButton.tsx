"use client";

import { useRouter } from "next/navigation";
import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteInsumoAction } from "./actions";

export function DeleteInsumoButton({ id }: { id: string }) {
  const router = useRouter();

  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-${id}`}
      title="¿Eliminar este insumo?"
      description="Se borra también su historial de stock."
      confirmLabel="Eliminar"
      size="sm"
      onConfirm={async ({ approval }) => {
        const result = await deleteInsumoAction(id, approval);
        if (result.ok) {
          router.push("/insumos");
          router.refresh();
        }
        return result;
      }}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
