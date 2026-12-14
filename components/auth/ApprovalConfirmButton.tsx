"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApprovalFields, EMPTY_APPROVAL, isApprovalFilled } from "@/components/auth/ApprovalFields";
import type { ApprovalContext, ApprovalInput } from "@/lib/auth/schema";

type Result = { ok: boolean; error?: string };

type Props = {
  children: ReactNode;
  title: string;
  description?: string;
  confirmLabel: string;
  // Who to preselect as approver: the event's supervisor, or the current user.
  context: ApprovalContext;
  // Keeps field ids unique when several buttons share a page (one per row).
  idPrefix: string;
  // When set, the dialog also asks for a written reason (e.g. cancellations).
  reasonLabel?: string;
  onConfirm: (input: { approval: ApprovalInput; reason: string }) => Promise<Result>;
  variant?: "default" | "destructive" | "outline" | "ghost";
  size?: "default" | "sm" | "xs" | "icon-sm";
  className?: string;
  "aria-label"?: string;
};

// ConfirmButton for actions marked "con aprobación" (docs/rbac-plan.md §5):
// the same themed dialog, plus WHO authorizes and their code — and, when asked,
// a reason. The server verifies the code; a wrong one keeps the dialog open
// with the message.
export function ApprovalConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  context,
  idPrefix,
  reasonLabel,
  onConfirm,
  variant = "destructive",
  size,
  className,
  "aria-label": ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [approval, setApproval] = useState<ApprovalInput>(EMPTY_APPROVAL);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setApproval(EMPTY_APPROVAL);
    setReason("");
    setError(null);
  }

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    const result = await onConfirm({ approval, reason });
    setLoading(false);
    if (result.ok) close();
    else setError(result.error ?? "No se pudo completar la acción");
  }

  const missingReason = reasonLabel !== undefined && !reason.trim();

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        variant={variant}
        size={size}
        className={className}
        aria-label={ariaLabel}
      >
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive
        loading={loading}
        error={error}
        confirmDisabled={!isApprovalFilled(approval) || missingReason}
        onConfirm={handleConfirm}
        onCancel={close}
      >
        {reasonLabel !== undefined && (
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-motivo`}>{reasonLabel}</Label>
            <Textarea
              id={`${idPrefix}-motivo`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
          </div>
        )}
        {/* Mounted only while open, so the approver list loads fresh each time. */}
        {open && (
          <ApprovalFields
            context={context}
            idPrefix={idPrefix}
            value={approval}
            onChange={setApproval}
          />
        )}
      </ConfirmDialog>
    </>
  );
}
