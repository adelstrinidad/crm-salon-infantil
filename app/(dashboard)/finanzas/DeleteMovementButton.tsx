"use client";

import { useRouter } from "next/navigation";
import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { deleteMovementAction } from "./actions";

export function DeleteMovementButton({ id, redirectTo }: { id: string; redirectTo?: string }) {
  const router = useRouter();

  return (
    <ApprovalConfirmButton
      context={{ general: true }}
      idPrefix={`eliminar-mov-${id}`}
      title="¿Eliminar este movimiento?"
      description="Borrar un movimiento cambia los saldos: necesita la autorización de un supervisor."
      confirmLabel="Eliminar"
      variant="ghost"
      size="xs"
      className="text-destructive hover:underline"
      onConfirm={async ({ approval }) => {
        const result = await deleteMovementAction(id, approval);
        if (result.ok && redirectTo) {
          router.push(redirectTo);
          router.refresh();
        }
        return result;
      }}
    >
      Eliminar
    </ApprovalConfirmButton>
  );
}
