"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  approvalCodeResetSchema,
  requestResetSchema,
  MAX_APPROVAL_CODE_LENGTH,
  MAX_EMAIL_LENGTH,
  type ApprovalCodeResetInput,
  type RequestResetInput,
} from "@/lib/auth/schema";
import { resetPasswordWithApprovalCodeAction, requestPasswordResetAction } from "@/lib/auth/actions";
import { PasswordFields } from "@/components/auth/PasswordFields";

type Mode = "codigo" | "email";

// Two recovery routes on one screen: your own approval code (ADMIN/SUPERVISOR
// only; works with no email configured, for someone standing at the venue) and
// an emailed link.
// Both validate on the client with the same Zod schema the Server Action uses,
// so a mismatched password never costs a round trip.
export function RecuperarForm() {
  const [mode, setMode] = useState<Mode>("codigo");
  const [codeDone, setCodeDone] = useState(false);
  const [mailSent, setMailSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const codeForm = useForm<ApprovalCodeResetInput>({
    resolver: zodResolver(approvalCodeResetSchema),
    defaultValues: { email: "", approvalCode: "", password: "", confirmPassword: "" },
  });

  const mailForm = useForm<RequestResetInput>({
    resolver: zodResolver(requestResetSchema),
    defaultValues: { email: "" },
  });

  const submitCode = codeForm.handleSubmit(async (data) => {
    setServerError(null);
    const result = await resetPasswordWithApprovalCodeAction(data);
    if (result.ok) setCodeDone(true);
    else setServerError(result.error);
  });

  const submitMail = mailForm.handleSubmit(async (data) => {
    setServerError(null);
    const result = await requestPasswordResetAction(data);
    if (result.ok) setMailSent(true);
    else setServerError(result.error);
  });

  const switchMode = (next: Mode) => {
    setServerError(null);
    setMode(next);
  };

  if (codeDone) {
    return (
      <div className="space-y-4">
        <p className="text-sm">Listo: tu contraseña fue actualizada.</p>
        <Link href="/login" className="block">
          <Button size="lg" className="w-full">
            Ir a iniciar sesión
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Método de recuperación"
        className="flex gap-1 rounded-md bg-muted p-1"
      >
        <TabButton active={mode === "codigo"} onClick={() => switchMode("codigo")}>
          Código de aprobación
        </TabButton>
        <TabButton active={mode === "email"} onClick={() => switchMode("email")}>
          Enlace por email
        </TabButton>
      </div>

      {mode === "codigo" ? (
        <form onSubmit={submitCode} className="space-y-4" noValidate>
          <p className="text-sm text-muted-foreground">
            Para administradores y supervisores: ingresá el email de tu cuenta, tu código de
            aprobación y elegí una contraseña nueva. Si no tenés código, pedile a un administrador
            que te asigne una contraseña nueva desde Usuarios, o usá el enlace por email.
          </p>
          <div className="space-y-1">
            <Label htmlFor="codeEmail">Email</Label>
            <Input
              id="codeEmail"
              type="email"
              autoComplete="email"
              maxLength={MAX_EMAIL_LENGTH}
              aria-invalid={!!codeForm.formState.errors.email}
              {...codeForm.register("email")}
            />
            {codeForm.formState.errors.email && (
              <p className="text-sm text-destructive">{codeForm.formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="approvalCode">Código de aprobación</Label>
            <PasswordInput
              id="approvalCode"
              secretLabel="Código de aprobación"
              autoComplete="off"
              maxLength={MAX_APPROVAL_CODE_LENGTH}
              aria-invalid={!!codeForm.formState.errors.approvalCode}
              {...codeForm.register("approvalCode")}
            />
            {codeForm.formState.errors.approvalCode && (
              <p className="text-sm text-destructive">
                {codeForm.formState.errors.approvalCode.message}
              </p>
            )}
          </div>
          <PasswordFields register={codeForm.register} errors={codeForm.formState.errors} />
          {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
          <Button type="submit" disabled={codeForm.formState.isSubmitting} size="lg" className="w-full">
            {codeForm.formState.isSubmitting ? "Guardando…" : "Cambiar contraseña"}
          </Button>
        </form>
      ) : mailSent ? (
        <p className="text-sm">
          Si ese email corresponde a una cuenta, te enviamos un enlace para restablecer la
          contraseña. Vence en 1 hora.
        </p>
      ) : (
        <form onSubmit={submitMail} className="space-y-4" noValidate>
          <p className="text-sm text-muted-foreground">
            Te enviamos un enlace de un solo uso al email de la cuenta.
          </p>
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              maxLength={MAX_EMAIL_LENGTH}
              aria-invalid={!!mailForm.formState.errors.email}
              {...mailForm.register("email")}
            />
            {mailForm.formState.errors.email && (
              <p className="text-sm text-destructive">{mailForm.formState.errors.email.message}</p>
            )}
          </div>
          {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
          <Button type="submit" disabled={mailForm.formState.isSubmitting} size="lg" className="w-full">
            {mailForm.formState.isSubmitting ? "Enviando…" : "Enviar enlace"}
          </Button>
        </form>
      )}

      <p className="text-center text-sm">
        <Link href="/login" className="text-muted-foreground underline hover:text-foreground">
          Volver a iniciar sesión
        </Link>
      </p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex-1 rounded px-3 py-1.5 text-sm transition-colors",
        active ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
