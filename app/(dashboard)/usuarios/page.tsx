import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { listUsers, type UserSummary } from "@/lib/users/usersService";
import { cn } from "@/lib/utils";

function ActiveBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center rounded-full border bg-success/10 text-success border-success/20 px-2.5 py-0.5 text-xs font-medium">
      Activo
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full border bg-muted text-muted-foreground border-border px-2.5 py-0.5 text-xs font-medium">
      Inactivo
    </span>
  );
}

function EditLink({ user }: { user: UserSummary }) {
  return (
    <Link
      href={`/usuarios/${user.id}/editar`}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
      aria-label={`Editar ${user.name}`}
    >
      Editar
    </Link>
  );
}

// Few rows (one venue's staff), so no filters or pagination.
export default async function UsuariosPage() {
  const actor = await requireRole("ADMIN");
  const users = await listUsers();

  const newUserLink = (
    <Link href="/usuarios/nuevo" className={cn(buttonVariants())}>
      <Plus className="size-4" />
      Nuevo usuario
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Usuarios" action={newUserLink} />

      {users.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Todavía no hay usuarios"
          description="Creá una cuenta para cada persona que use el sistema, con el rol que le corresponde."
          action={newUserLink}
        />
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-muted-foreground uppercase text-xs">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Nombre</th>
                  <th className="px-4 py-3 text-left font-medium">Email</th>
                  <th className="px-4 py-3 text-left font-medium">Rol</th>
                  <th className="px-4 py-3 text-left font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-3 font-medium">
                      {u.name}
                      {u.id === actor.id && (
                        <span className="ml-2 text-xs text-muted-foreground">(vos)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                    <td className="px-4 py-3">{ROLE_LABELS[u.role]}</td>
                    <td className="px-4 py-3">
                      <ActiveBadge active={u.active} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <EditLink user={u} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: cards */}
          <ul className="md:hidden space-y-3">
            {users.map((u) => (
              <li key={u.id} className="rounded-xl border border-border bg-card shadow-sm">
                <div className="p-4 min-w-0">
                  <p className="font-medium truncate">
                    {u.name}
                    {u.id === actor.id && (
                      <span className="ml-2 text-xs text-muted-foreground">(vos)</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground truncate">{u.email}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <ActiveBadge active={u.active} />
                    <span className="text-sm font-medium">{ROLE_LABELS[u.role]}</span>
                  </div>
                </div>
                <div className="flex gap-2 border-t border-border/60 px-4 py-2.5">
                  <EditLink user={u} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
