"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { PasswordFields } from "@/components/auth/PasswordFields";
import { chooseOwnPasswordSchema, type ChooseOwnPasswordInput } from "@/lib/auth/schema";
import { chooseOwnPasswordAction } from "@/lib/auth/actions";

// Validated on the client with the same schema the action re-checks. On
// success the action redirects to /eventos, so only errors come back here.
export function ElegirPasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<ChooseOwnPasswordInput>({
    resolver: zodResolver(chooseOwnPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    const result = await chooseOwnPasswordAction(data);
    if (result && !result.ok) setServerError(result.error);
  });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <PasswordFields register={form.register} errors={form.formState.errors} />
      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
      <Button type="submit" disabled={form.formState.isSubmitting} size="lg" className="w-full">
        {form.formState.isSubmitting ? "Guardando…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
