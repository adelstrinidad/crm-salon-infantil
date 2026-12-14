"use client";

import { ApprovalConfirmButton } from "@/components/auth/ApprovalConfirmButton";
import { cancelEventAction } from "../actions";

// Cancelling moves the event to SUSPENDIDO; it asks for a reason and a
// supervisor's own code (the event's supervisor comes preselected).
export function CancelEventButton({ eventId }: { eventId: string }) {
  return (
    <ApprovalConfirmButton
      context={{ eventId }}
      idPrefix={`cancelar-${eventId}`}
      title="¿Cancelar este evento?"
      description="El evento pasa a Suspendido. Queda registrado quién lo canceló, quién lo autorizó y por qué."
      reasonLabel="Motivo de la cancelación"
      confirmLabel="Sí, cancelar"
      variant="outline"
      onConfirm={({ approval, reason }) => cancelEventAction(eventId, { ...approval, reason })}
    >
      Cancelar evento
    </ApprovalConfirmButton>
  );
}
