import { PageHeader } from "@/components/ui/page-header";
import { CreateUserForm } from "@/components/usuarios/UserForms";
import { requireRole } from "@/lib/auth/session";
import { createUserAction } from "../actions";

export default async function NuevoUsuarioPage() {
  await requireRole("ADMIN");
  return (
    <div>
      <PageHeader title="Nuevo usuario" />
      <CreateUserForm onSubmit={createUserAction} />
    </div>
  );
}
