# Test plan — RBAC rutas (phase 1: route gating + nav)

Rule source: `docs/rbac-plan.md` §4, implemented in `lib/auth/routeAccess.ts`.
Spec: `e2e/tests/rbac/e2e/rbac-rutas.spec.ts`. Expected per-role data:
`e2e/test-data/static/rbac/route-access.ts`.

The admin acts in the stored admin session; the user under test is created
through `/usuarios` and logs in through the `guest` fixture (separate browser).

| Scenario | Tag | Why |
|---|---|---|
| PERSONAL sees only Calendario/Eventos/Insumos in the nav; `/reportes`, `/clientes`, `/eventos/nuevo`, `/finanzas` → 404 | `@e2e` | Floor staff never reach money, clients or event editing |
| SUPERVISOR sees the operational nav; `/clientes` opens; `/finanzas`, `/pagos/prestadores`, `/reportes`, `/usuarios` → 404 | `@e2e` | Most-specific match: `/finanzas/movimientos` open, `/finanzas` closed |
| ADMIN keeps every nav item and the admin-only screens | `@regression` | Gating must not regress the owner's access |

**Assertions**: the 404 is checked twice — the HTTP status of the navigation
(`response.status() === 404`, produced by the proxy rewrite or `notFound()`)
and the visible Next 404 page (`Messages.NOT_FOUND`). Nav links are matched
with `exact: true` ("Personal" is a substring of "Pago personal").

**Data**: `generateUsuario()` — unique email/name per run (stateful dev.db).

**Not covered here** (unit/integration instead):
- Every row of the route map, deny-by-default, trailing slashes, look-alike
  prefixes (`/eventosx`) → `lib/auth/routeAccess.test.ts`.
- A demoted user losing a screen on the next request while their JWT still
  carries the old role → `tests/integration/routeAccess.test.ts`.

**Out of scope for phase 1**: read-only trimming inside allowed screens (the
"👁️" rows: hidden buttons, only today's events, no financial block, no
purchase prices). E.g. PERSONAL still sees the "+ Nuevo" link on `/eventos`; it
leads to a 404.
