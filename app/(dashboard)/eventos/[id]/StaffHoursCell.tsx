"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { HoursInput } from "@/components/ui/hours-input";
import { formatHHMM } from "@/lib/staff/hours";
import { setStaffActualAction } from "./staff-actions";

// "Real" cell of the event's Personal table: log or correct the hours an
// employee actually worked, right from the event page. A paid line is
// read-only (its cost is settled).
export function StaffHoursCell({
  eventId,
  staffId,
  staffName,
  estMinutes,
  actualMinutes,
  editable,
}: {
  eventId: string;
  staffId: string;
  staffName: string;
  estMinutes: number | null;
  actualMinutes: number | null;
  editable: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(actualMinutes ?? estMinutes ?? 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    const result = await setStaffActualAction(eventId, staffId, draft);
    setSaving(false);
    if (result.ok) setEditing(false);
    else setError(result.error ?? "No se pudieron guardar las horas");
  }

  if (editing) {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center justify-end gap-2" role="group" aria-label={`Horas reales de ${staffName}`}>
          <HoursInput minutes={draft} onChange={setDraft} disabled={saving} />
          <Button onClick={save} disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
          <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
            Cancelar
          </Button>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  const startEditing = () => {
    setDraft(actualMinutes ?? estMinutes ?? 0);
    setError(null);
    setEditing(true);
  };

  return (
    <div className="flex items-center justify-end gap-2">
      {actualMinutes != null ? (
        <span>{formatHHMM(actualMinutes)} hs</span>
      ) : (
        <span className="text-amber-700">Sin registrar</span>
      )}
      {editable && (
        <Button
          size="sm"
          variant="outline"
          aria-label={`${actualMinutes != null ? "Editar" : "Registrar"} horas de ${staffName}`}
          onClick={startEditing}
        >
          {actualMinutes != null ? "Editar" : "Registrar"}
        </Button>
      )}
    </div>
  );
}
