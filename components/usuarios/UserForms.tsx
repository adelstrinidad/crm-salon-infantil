"use client";

import { useState } from "react";
import { useForm, useWatch, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordFields } from "@/components/auth/PasswordFields";
import { RoleSelect } from "@/components/usuarios/RoleSelect";
import { cn } from "@/lib/utils";
import { MAX_EMAIL_LENGTH } from "@/lib/auth/schema";
import {
  createUserSchema,
  updateUserSchema,
  setUserPasswordSchema,
  MAX_USER_NAME_LENGTH,
  type CreateUserInput,
  type UpdateUserInput,
  type SetUserPasswordInput,
} from "@/lib/users/schema";

type Result = { ok: boolean; error?: string };

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

// Name + email, shared by create and edit (same generic shape as
// PasswordFields).
type IdentityShape = { name: string; email: string };

function IdentityFields<T extends IdentityShape>({
  register,
  errors,
}: {
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-1">
        <Label htmlFor="name">Nombre</Label>
        <Input
          id="name"
          maxLength={MAX_USER_NAME_LENGTH}
          aria-invalid={!!errors.name}
          {...register("name" as never)}
        />
        <FieldError message={errors.name?.message as string | undefined} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="off"
          maxLength={MAX_EMAIL_LENGTH}
          aria-invalid={!!errors.email}
          {...register("email" as never)}
        />
        <FieldError message={errors.email?.message as string | undefined} />
      </div>
    </div>
  );
}

function FormActions({ isSubmitting, submitLabel }: { isSubmitting: boolean; submitLabel: string }) {
  return (
    <div className="flex gap-3">
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Guardando…" : submitLabel}
      </Button>
      <Link href="/usuarios" className={cn(buttonVariants({ variant: "outline" }))}>
        Cancelar
      </Link>
    </div>
  );
}

export function CreateUserForm({ onSubmit }: { onSubmit: (data: CreateUserInput) => Promise<Result> }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", role: "PERSONAL", password: "", confirmPassword: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    const result = await onSubmit(data);
    if (result.ok) {
      router.push("/usuarios");
      router.refresh();
    } else {
      setServerError(result.error ?? "Error al guardar");
    }
  });

  return (
    <form onSubmit={submit} className="space-y-6 max-w-xl" noValidate>
      <IdentityFields register={form.register} errors={errors} />
      <div className="space-y-1">
        <Label htmlFor="role">Rol</Label>
        <RoleSelect
          id="role"
          value={role}
          onChange={(role) => form.setValue("role", role, { shouldDirty: true })}
        />
      </div>
      <PasswordFields register={form.register} errors={errors} />
      <p className="text-xs text-muted-foreground">
        Es una contraseña temporal: pasásela en persona. Al entrar por primera vez va a tener
        que elegir una propia, así nadie más la conoce.
      </p>
      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
      <FormActions isSubmitting={isSubmitting} submitLabel="Crear usuario" />
    </form>
  );
}

export function EditUserForm({
  defaultValues,
  isSelf,
  onSubmit,
}: {
  defaultValues: UpdateUserInput;
  isSelf: boolean;
  onSubmit: (data: UpdateUserInput) => Promise<Result>;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues,
  });
  const { errors, isSubmitting } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    const result = await onSubmit(data);
    if (result.ok) {
      router.push("/usuarios");
      router.refresh();
    } else {
      setServerError(result.error ?? "Error al guardar");
    }
  });

  return (
    <form onSubmit={submit} className="space-y-6 max-w-xl" noValidate>
      <IdentityFields register={form.register} errors={errors} />
      <div className="space-y-1">
        <Label htmlFor="role">Rol</Label>
        <RoleSelect
          id="role"
          value={role}
          onChange={(role) => form.setValue("role", role, { shouldDirty: true })}
        />
      </div>
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register("active")} className="size-4 rounded border-input" />
          Activo
        </label>
        <p className="text-xs text-muted-foreground">
          {isSelf
            ? "Es tu propia cuenta: no podés desactivarla ni quitarte el rol de administrador."
            : "Un usuario inactivo no puede iniciar sesión. Si está conectado, queda afuera en su próximo clic."}
        </p>
      </div>
      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
      <FormActions isSubmitting={isSubmitting} submitLabel="Guardar cambios" />
    </form>
  );
}

export function SetUserPasswordForm({
  onSubmit,
}: {
  onSubmit: (data: SetUserPasswordInput) => Promise<Result>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<SetUserPasswordInput>({
    resolver: zodResolver(setUserPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    setDone(false);
    const result = await onSubmit(data);
    if (result.ok) {
      form.reset();
      setDone(true);
    } else {
      setServerError(result.error ?? "Error al guardar");
    }
  });

  return (
    <form onSubmit={submit} className="space-y-4 max-w-xl" noValidate>
      <PasswordFields register={form.register} errors={errors} />
      {serverError && <p className="text-sm text-destructive font-medium">{serverError}</p>}
      {done && (
        <p role="status" className="text-sm text-success font-medium">
          Contraseña actualizada.
        </p>
      )}
      <Button type="submit" variant="outline" disabled={isSubmitting}>
        {isSubmitting ? "Guardando…" : "Restablecer contraseña"}
      </Button>
    </form>
  );
}
