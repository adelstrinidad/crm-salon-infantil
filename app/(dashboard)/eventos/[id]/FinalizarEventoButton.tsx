"use client";

import { useRouter } from "next/navigation";
import { Flag } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-dialog";
import { finalizarEventoAction } from "./actions";

// "Finalizar evento": closes a running event (EN_CURSO → CERRADO). Whatever is
// still pending is listed in the dialog but doesn't block it.
export function FinalizarEventoButton({
  eventId,
  pendingItems,
  afterNote,
  redirectTo,
}: {
  eventId: string;
  pendingItems: string[];
  // What the viewer can still do once it is closed (depends on the role).
  afterNote: string;
  // Where to go afterwards when the viewer can't see closed events (else the
  // refreshed page would answer 404).
  redirectTo?: string;
}) {
  const router = useRouter();

  async function finalize() {
    const result = await finalizarEventoAction(eventId);
    if (result.ok && redirectTo) router.push(redirectTo);
    return result;
  }

  return (
    <ConfirmButton
      title="¿Finalizar el evento?"
      description="El evento pasa a Cerrado."
      confirmLabel="Sí, finalizar"
      variant="default"
      onConfirm={finalize}
      body={
        pendingItems.length > 0 ? (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-100/50 p-3 text-sm text-amber-900">
            <p className="font-medium">Todavía queda pendiente:</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {pendingItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-xs">{afterNote}</p>
          </div>
        ) : null
      }
    >
      <Flag className="size-4" />
      Finalizar evento
    </ConfirmButton>
  );
}
