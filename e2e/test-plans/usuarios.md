# Test plan — Usuarios (RBAC phase 0)

Screen: `/usuarios` (ADMIN only). Spec: `e2e/tests/usuarios/e2e/usuarios.spec.ts`.

The admin acts in the stored admin session; the managed user acts in the
`guest` fixture (a separate logged-out browser context).

| Scenario | Tag | Why |
|---|---|---|
| Admin reaches Usuarios from the nav | `@smoke` | Entry point exists |
| New PERSONAL user logs in; no Usuarios link; `/usuarios` → 404 | `@e2e` | Role gate on the page, not just the nav |
| Deactivated user's login is refused (same message as bad password) | `@e2e` | Soft delete blocks access, no enumeration |
| Deactivating a logged-in user ends their session on next navigation | `@e2e` | Server re-reads the user from DB; the JWT alone is not trusted |
| Admin sets a user's password; user logs in with it | `@e2e` | Recovery without email |
| Duplicate email refused | `@regression` | Unique account per email |
| Admin cannot demote themselves | `@regression` | Lockout guard |
| New SUPERVISOR sets a first approval code in /cuenta (no current code asked) and voids a consumo on an event the admin started, picking themselves in "Supervisor" (`tests/auth/e2e/aprobacion-supervisor.spec.ts`) | `@e2e` | One code per supervisor; the event keeps its supervisor (admin still preselected) |

**Data**: `generateUsuario()` — unique email/name per run (stateful dev.db).
Created users accumulate in dev.db; they are harmless (unique emails).

**Not covered here** (unit/integration instead): last-active-admin guard with
two admins (`tests/integration/users.test.ts`), token role vs DB role
(`tests/integration/session.test.ts`), manager-code reset by email
(`tests/integration/users.test.ts`).
