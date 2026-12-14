import { AuthShell } from "@/components/auth/AuthShell";
import { requireSessionForPasswordChange } from "@/lib/auth/session";
import { logoutAction } from "@/lib/auth/actions";
import { ElegirPasswordForm } from "./ElegirPasswordForm";

// Reached on first login when an admin chose this user's password: until they
// pick their own, every other screen sends them here (requireSession).
export default async function CambiarPasswordPage() {
  const user = await requireSessionForPasswordChange();

  return (
    <AuthShell
      title="Elegí tu contraseña"
      subtitle={`Hola, ${user.name}. La contraseña con la que entraste te la dio otra persona: elegí una nueva para seguir.`}
    >
      <ElegirPasswordForm />
      <form action={logoutAction} className="text-center">
        <button type="submit" className="text-sm text-muted-foreground underline hover:text-foreground">
          Cerrar sesión
        </button>
      </form>
    </AuthShell>
  );
}
