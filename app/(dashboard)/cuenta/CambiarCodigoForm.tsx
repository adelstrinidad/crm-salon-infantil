"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  changeApprovalCodeSchema,
  type ChangeApprovalCodeInput,
  MIN_APPROVAL_CODE_LENGTH,
  MAX_APPROVAL_CODE_LENGTH,
} from "@/lib/auth/schema";
import { changeApprovalCodeAction, requestApprovalCodeResetAction } from "@/lib/auth/actions";

const EMPTY = { currentCode: "", code: "", confirmCode: "" };

// Set (first time) or rotate (needs the current one) YOUR approval code. After
// a first-time set the form is rebuilt as a rotation form (its schema now asks
// for the current code); the success notice lives out here so it survives.
export function CambiarCodigoForm({ hasCode }: { hasCode: boolean }) {
  const router = useRouter();
  const [hasCodeNow, setHasCodeNow] = useState(hasCode);
  const [done, setDone] = useState(false);

  return (
    <div className="space-y-4">
      <CodeForm
        key={String(hasCodeNow)}
        hasCode={hasCodeNow}
        onSubmitting={() => setDone(false)}
        onSaved={() => {
          setDone(true);
          if (!hasCodeNow) {
            setHasCodeNow(true);
            router.refresh(); // the page copy above still says "todavía no tenés uno"
          }
        }}
      />
      {done && <p className="text-sm text-foreground font-medium">Código actualizado.</p>}
    </div>
  );
}

function CodeForm({
  hasCode,
  onSubmitting,
  onSaved,
}: {
  hasCode: boolean;
  onSubmitting: () => void;
  onSaved: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [linkSent, setLinkSent] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);

  const form = useForm<ChangeApprovalCodeInput>({
    resolver: zodResolver(changeApprovalCodeSchema(hasCode)),
    defaultValues: EMPTY,
  });

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    onSubmitting();
    const result = await changeApprovalCodeAction(data);
    if (result.ok) {
      form.reset(EMPTY);
      onSaved();
    } else {
      setServerError(result.error);
    }
  });

  return (
    <form onSubmit={submit} className="space-y-4 max-w-sm" noValidate>
      {hasCode && (
        <div className="space-y-1">
          <Label htmlFor="currentCode">Código actual</Label>
          <PasswordInput
            id="currentCode"
            secretLabel="Código actual"
            autoComplete="off"
            maxLength={MAX_APPROVAL_CODE_LENGTH}
            aria-invalid={!!form.formState.errors.currentCode}
            {...form.register("currentCode")}
          />
          {form.formState.errors.currentCode && (
            <p className="text-sm text-destructive">{form.formState.errors.currentCode.message}</p>
          )}
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor="code">Código nuevo</Label>
        <PasswordInput
          id="code"
          secretLabel="Código nuevo"
          autoComplete="off"
          maxLength={MAX_APPROVAL_CODE_LENGTH}
          aria-invalid={!!form.formState.errors.code}
          {...form.register("code")}
        />
        {form.formState.errors.code ? (
          <p className="text-sm text-destructive">{form.formState.errors.code.message}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Entre {MIN_APPROVAL_CODE_LENGTH} y {MAX_APPROVAL_CODE_LENGTH} caracteres
          </p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor="confirmCode">Repetir código</Label>
        <PasswordInput
          id="confirmCode"
          secretLabel="Repetir código"
          autoComplete="off"
          maxLength={MAX_APPROVAL_CODE_LENGTH}
          aria-invalid={!!form.formState.errors.confirmCode}
          {...form.register("confirmCode")}
        />
        {form.formState.errors.confirmCode && (
          <p className="text-sm text-destructive">{form.formState.errors.confirmCode.message}</p>
        )}
      </div>
      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Guardando…" : hasCode ? "Cambiar código" : "Guardar código"}
        </Button>
        {/* The escape hatch when the current code is lost: a single-use link to
            your own email, the same anchor the password recovery uses. */}
        {hasCode && (
          <Button
            type="button"
            variant="outline"
            disabled={sendingLink || linkSent}
            onClick={async () => {
              setServerError(null);
              setSendingLink(true);
              const result = await requestApprovalCodeResetAction();
              setSendingLink(false);
              if (result.ok) setLinkSent(true);
              else setServerError(result.error);
            }}
          >
            {sendingLink ? "Enviando…" : "¿Olvidaste el código?"}
          </Button>
        )}
      </div>
      {linkSent && (
        <p className="text-sm">
          Te enviamos un enlace a tu email para elegir un código nuevo. Vence en 1 hora.
        </p>
      )}
    </form>
  );
}
