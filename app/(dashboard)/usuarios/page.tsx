import Link from "next/link";
import { Plus, ShieldCheck, Search } from "lucide-react";
import { buttonVariants, Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectFilter } from "@/components/ui/select-filter";
import { SortSelect } from "@/components/ui/sort-select";
import { Pager } from "@/components/ui/pager";
import { parsePage, buildPaginated } from "@/lib/pagination";
import {
  USER_SORT_OPTIONS,
  DEFAULT_USER_SORT,
  USER_STATUS_OPTIONS,
  parseUserFilters,
} from "@/lib/users/listFilters";
import { USER_ROLES } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { listUsersFiltered, type UserSummary } from "@/lib/users/usersService";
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

type Props = {
  searchParams: Promise<{ page?: string; q?: string; rol?: string; estado?: string; sort?: string }>;
};

export default async function UsuariosPage({ searchParams }: Props) {
  const actor = await requireRole("ADMIN");
  const params = await searchParams;
  const pageParams = parsePage(params.page, 15);
  const sort = params.sort || DEFAULT_USER_SORT;

  const { rows, total } = await listUsersFiltered({
    q: params.q || undefined,
    ...parseUserFilters(params),
    sort,
    skip: pageParams.skip,
    take: pageParams.take,
  });
  const { rows: users, page, pageCount } = buildPaginated(rows, total, pageParams);
  const filterQuery = { q: params.q, rol: params.rol, estado: params.estado, sort: params.sort };
  const hasFilters = Boolean(params.q || params.rol || params.estado);

  const newUserLink = (
    <Link href="/usuarios/nuevo" className={cn(buttonVariants())}>
      <Plus className="size-4" />
      Nuevo usuario
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Usuarios" action={newUserLink} />

      {/* Filters + sort */}
      <Card className="p-4">
        <form method="GET" className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 w-full sm:w-56">
            <label htmlFor="usuarios-q" className="text-sm font-medium">Buscar</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="usuarios-q"
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Nombre o email…"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1 w-full sm:w-44">
            <label className="text-sm font-medium">Rol</label>
            <SelectFilter
              name="rol"
              defaultValue={params.rol ?? ""}
              allLabel="Todos"
              options={USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            />
          </div>
          <div className="space-y-1 w-full sm:w-40">
            <label className="text-sm font-medium">Estado</label>
            <SelectFilter
              name="estado"
              defaultValue={params.estado ?? ""}
              allLabel="Todos"
              options={[...USER_STATUS_OPTIONS]}
            />
          </div>
          <div className="space-y-1 w-full sm:w-52">
            <label className="text-sm font-medium">Ordenar por</label>
            <SortSelect name="sort" defaultValue={sort} options={USER_SORT_OPTIONS} />
          </div>
          <Button type="submit">Filtrar</Button>
          <Link href="/usuarios" className={cn(buttonVariants({ variant: "outline" }))}>
            Limpiar
          </Link>
        </form>
      </Card>

      {users.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={hasFilters ? "Sin resultados" : "Todavía no hay usuarios"}
          description={
            hasFilters
              ? "Ningún usuario coincide con los filtros. Probá ajustarlos o limpiarlos."
              : "Creá una cuenta para cada persona que use el sistema, con el rol que le corresponde."
          }
          action={
            hasFilters ? (
              <Link href="/usuarios" className={cn(buttonVariants({ variant: "outline" }))}>
                Limpiar filtros
              </Link>
            ) : (
              newUserLink
            )
          }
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

      {total > 0 && (
        <Pager page={page} pageCount={pageCount} total={total} basePath="/usuarios" query={filterQuery} />
      )}
    </div>
  );
}
