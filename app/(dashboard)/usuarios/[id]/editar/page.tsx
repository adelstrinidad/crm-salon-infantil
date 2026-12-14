import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { SectionTitle } from "@/components/ui/section-title";
import { EditUserForm, SetUserPasswordForm } from "@/components/usuarios/UserForms";
import { requireRole } from "@/lib/auth/session";
import { getUser } from "@/lib/users/usersService";
import type { UpdateUserInput, SetUserPasswordInput } from "@/lib/users/schema";
import { updateUserAction, setUserPasswordAction } from "../../actions";

type Props = { params: Promise<{ id: string }> };

export default async function EditarUsuarioPage({ params }: Props) {
  const actor = await requireRole("ADMIN");
  const { id } = await params;
  const user = await getUser(id);
  if (!user) notFound();

  async function handleUpdate(data: UpdateUserInput) {
    "use server";
    return updateUserAction(id, data);
  }

  async function handleSetPassword(data: SetUserPasswordInput) {
    "use server";
    return setUserPasswordAction(id, data);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Editar usuario" />
      <Card className="p-6">
        <EditUserForm
          defaultValues={{ name: user.name, email: user.email, role: user.role, active: user.active }}
          isSelf={user.id === actor.id}
          onSubmit={handleUpdate}
        />
      </Card>
      <Card className="p-6 space-y-4">
        <div className="space-y-1">
          <SectionTitle>Restablecer contraseña</SectionTitle>
          <p className="text-sm text-muted-foreground">
            Para cuando {user.name} olvidó la suya. Elegí una temporal y pasásela en persona: al
            entrar va a tener que cambiarla por una propia.
          </p>
        </div>
        <SetUserPasswordForm onSubmit={handleSetPassword} />
      </Card>
    </div>
  );
}
