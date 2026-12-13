"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getApprovalOptionsAction } from "@/lib/auth/approvalActions";
import type { Approver } from "@/lib/auth/approval";
import {
  MAX_APPROVAL_CODE_LENGTH,
  type ApprovalContext,
  type ApprovalInput,
} from "@/lib/auth/schema";

export const EMPTY_APPROVAL: ApprovalInput = { approverId: "", code: "" };

type Props = {
  // Where the dialog was opened from, so the server can preselect the event's
  // supervisor.
  context: ApprovalContext;
  // Keeps ids unique when several dialogs can be on one page (one per row).
  idPrefix: string;
  value: ApprovalInput;
  onChange: Dispatch<SetStateAction<ApprovalInput>>;
  labelClassName?: string;
};

// The two fields every approval-gated operation asks for: WHO authorizes
// (Supervisor) and THEIR code. The list holds every active ADMIN/SUPERVISOR
// with a code; the event's supervisor comes preselected, but anyone on the list
// can pick themselves and type their own code — the event keeps its supervisor.
export function ApprovalFields({ context, idPrefix, value, onChange, labelClassName }: Props) {
  const [approvers, setApprovers] = useState<Approver[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // Loaded when the dialog opens (not at page render) so a code someone set a
  // minute ago already shows up. Runs once per mount: `context` is a fresh
  // object literal on every parent render, so it is deliberately not a dep.
  useEffect(() => {
    let cancelled = false;
    getApprovalOptionsAction(context)
      .then((options) => {
        if (cancelled) return;
        setApprovers(options.approvers);
        // Never override a choice the user already made while loading.
        onChange((prev) =>
          prev.approverId ? prev : { ...prev, approverId: options.defaultApproverId }
        );
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const supervisorId = `${idPrefix}-supervisor`;
  const codeId = `${idPrefix}-codigo`;
  const items = Object.fromEntries((approvers ?? []).map((a) => [a.id, a.name]));

  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={supervisorId} className={labelClassName}>
          Supervisor *
        </Label>
        <Select
          items={items}
          value={value.approverId}
          onValueChange={(v) => onChange((prev) => ({ ...prev, approverId: (v as string) ?? "" }))}
          disabled={approvers === null}
        >
          <SelectTrigger id={supervisorId} aria-label="Supervisor" className="w-full">
            <SelectValue placeholder={approvers === null ? "Cargando…" : "Elegí quién autoriza"} />
          </SelectTrigger>
          <SelectContent>
            {(approvers ?? []).map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loadError && (
          <p className="text-xs text-destructive">No se pudo cargar la lista de supervisores.</p>
        )}
        {approvers?.length === 0 && (
          <p className="text-xs text-destructive">
            Nadie tiene un código de aprobación. Un administrador o supervisor puede crearlo en Mi
            cuenta.
          </p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor={codeId} className={labelClassName}>
          Código de aprobación *
        </Label>
        <PasswordInput
          id={codeId}
          secretLabel="Código de aprobación"
          autoComplete="off"
          maxLength={MAX_APPROVAL_CODE_LENGTH}
          value={value.code}
          onChange={(e) => onChange((prev) => ({ ...prev, code: e.target.value }))}
        />
      </div>
    </>
  );
}

// True when both fields carry something — gate the confirm button on it.
export function isApprovalFilled(value: ApprovalInput): boolean {
  return value.approverId !== "" && value.code !== "";
}
