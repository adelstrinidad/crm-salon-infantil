# Plan: control de acceso por roles (RBAC)

**Estado**: completo — F0 a F6 implementadas, más las vistas de solo lectura (👁️) por rol
**Alcance**: 44 pantallas, 57 server actions
**Fecha**: 2026-09-17

---

## 1. De dónde partimos

Hoy **no hay roles ni usuarios**. Los hechos, verificados en el código:

| Hecho | Dónde |
|---|---|
| Una sola cuenta: `getSoleUser()` devuelve la primera fila de `User` | `lib/auth/userService.ts` |
| La sesión no tiene identidad: el JWT solo dice `{ authenticated: true }` | `lib/auth/session.ts`, `lib/auth/jwt.ts` |
| El proxy es binario: con sesión entrás a todo, sin sesión a nada | `proxy.ts` |
| Las 57 actions solo llaman `requireSession()` — ninguna distingue quién sos | `app/(dashboard)/**/actions.ts` |
| El único control granular es el código de encargado, en 4 operaciones | `lib/auth/managerCode.ts` |

Consecuencia práctica: **un mozo que abre el dashboard ve la rentabilidad del salón, los costos de cada prestador, las cuentas bancarias y puede borrar un evento.** El código de encargado tapa cuatro agujeros puntuales, no separa responsabilidades.

Y falta el gate que motivó esta conversación: **suspender un evento no pide nada** — `SUSPENDIDO` es un valor más del selector "Estado" (`lib/events/schema.ts:13`).

---

## 2. Roles propuestos

Tres, que es lo que el negocio realmente tiene. Más roles es complejidad sin demanda.

| Rol | Quién es | Idea central |
|---|---|---|
| `ADMIN` | Dueño/a del salón | Ve y hace todo, incluida la plata y los usuarios |
| `SUPERVISOR` | Encargado/a de turno | **Opera** los eventos confirmados (los inicia, carga y cierra consumos) y **autoriza** lo sensible. No arma ni vende eventos, no ve clientes ni catálogo, no cobra el saldo y no toca la contabilidad |
| `PERSONAL` | Mozo, animador, cocina | Solo el evento del día: cargar consumos y cobrar invitados |

**Regla de oro**: `PERSONAL` nunca ve **costos ni rentabilidad**. Sí ve los **precios de venta** de los insumos, porque los necesita para cobrarle a un invitado. Sin cuentas, sin pagos, sin ganancia.

---

## 2.1 Aprobación: un código por supervisor

El código compartido único se reemplaza por **un código de aprobación por usuario** (solo `ADMIN` y `SUPERVISOR` tienen uno). Nada de email + contraseña: en el piso, pedir la contraseña de login para autorizar una anulación es fricción y mala higiene.

```prisma
model User {
  // …
  approvalCodeHash String?  // scrypt "salt:hash" — solo ADMIN y SUPERVISOR
}
```

### El evento tiene supervisor a cargo

```prisma
model Event {
  // …
  supervisorId String?   // quién inició el evento (EN_CURSO)
  supervisor   User?     @relation("EventSupervisor", fields: [supervisorId], references: [id])
}
```

`startConsumosAction` estampa `supervisorId` con el usuario que inicia el evento. **Ese dato no cambia**: el evento queda a cargo de quien lo abrió, pase lo que pase después.

### Autorizar cuando el titular no está

El diálogo de aprobación pasa de pedir **un código** a pedir **usuario + código**:

```
┌─────────────────────────────┐
│ Autorización requerida      │
│ Supervisor  [ Ana ▾ ]       │  ← prefill: supervisor del evento
│ Código      [ •••••• ] 👁    │
└─────────────────────────────┘
```

- Por defecto viene el supervisor a cargo del evento.
- Cualquier otro `SUPERVISOR`/`ADMIN` activo puede autorizar eligiéndose en la lista y poniendo **su** código.
- **El evento sigue asignado al supervisor original.** La aprobación no transfiere la responsabilidad del turno.
- La auditoría guarda `approvedByUserId`, así queda registrado que autorizó Ana un cambio en el evento de Bruno.

### Rate limit por usuario

Hoy el limiter del código es **global** (una sola cubeta para todo el sistema). Con códigos por usuario pasa a ser **por usuario**: que alguien se equivoque tres veces no puede bloquear las autorizaciones del resto del turno.

### Migración desde el código compartido

El `AppSetting.managerCodeHash` actual se copia como `approvalCodeHash` del usuario `ADMIN` inicial y la clave de `AppSetting` se da de baja. Nadie queda sin poder autorizar el día del deploy.

---

## 3. Prerrequisito: usuarios de verdad

RBAC no se puede montar sobre el modelo actual. Antes hace falta:

```prisma
enum UserRole {
  ADMIN
  SUPERVISOR
  PERSONAL
}

model User {
  // …campos actuales
  role     UserRole @default(ADMIN)
  active   Boolean  @default(true)
  name     String
}
```

- **JWT con identidad**: `{ sub: userId, role, exp, abs }` en lugar del `{ authenticated: true }` actual.
- **`getSoleUser()` desaparece**: pasa a `getCurrentUser()` leído de la sesión. Hoy lo usan `/cuenta`, el reset por código y el reset por mail — los tres tienen que resolver *cuál* usuario.
- **Pantalla `/usuarios`** (solo ADMIN): alta, baja lógica (`active`), cambio de rol, reset de contraseña de otro usuario.
- **El primer usuario** sigue viniendo del bootstrap `.env` y nace `ADMIN`.

Esto es trabajo real y toca auth entero: **es la fase más riesgosa del plan** y conviene hacerla sola, con la suite verde antes de seguir.

---

## 4. Matriz de pantallas

`✅` acceso · `👁️` solo lectura · `—` sin acceso (404, no un mensaje de "no autorizado": no revelamos que la pantalla existe)

### Operaciones

| Pantalla | ADMIN | SUPERVISOR | PERSONAL |
|---|:--:|:--:|:--:|
| `/calendario` | ✅ | 👁️ sin entrar a los eventos | 👁️ sin entrar a los eventos |
| `/eventos` (lista) | ✅ | 👁️ "Próximos eventos": reservados, señados, pagados o en curso, de hoy en adelante | 👁️ "Eventos de hoy" (más los que ya están en curso) |
| `/eventos/nuevo`, `/eventos/[id]/editar` | ✅ | — | — |
| `/eventos/[id]` (detalle) | ✅ | 👁️ precio, cobrado y saldo; sin costos, ganancia ni movimientos; sin editar, cancelar ni cobrar | 👁️ sin bloque financiero |
| `/eventos/[id]/consumos` | ✅ | ✅ | ✅ |
| `/eventos/[id]/consumos/reporte` | ✅ | ✅ | 👁️ |
| `/eventos/[id]/presupuesto` | ✅ | — | — |

> Un evento fuera de lo que el rol puede ver (un presupuesto para el supervisor, un evento de otro día para el personal) responde 404 también por URL directa: detalle, consumos y reporte (`lib/events/visibility.ts`).

### Clientes

| Pantalla | ADMIN | SUPERVISOR | PERSONAL |
|---|:--:|:--:|:--:|
| `/clientes` y subpantallas | ✅ | — | — |

> Datos personales (DNI, teléfono, dirección). No hay razón para que el personal de piso los vea.

### Catálogo

| Pantalla | ADMIN | SUPERVISOR | PERSONAL |
|---|:--:|:--:|:--:|
| `/servicios`, `/tipos-evento` | ✅ | — | — |
| `/prestadores`, `/personal` | ✅ | — | — |
| `/proveedores` | ✅ | — | — |
| `/insumos` | ✅ | ✅ sin precios de compra | 👁️ solo stock |
| `/compras` | ✅ | — | — |

> El supervisor no arma eventos, así que no necesita el catálogo. Ve los insumos porque los consumos los descuentan del stock.

### Finanzas

| Pantalla | ADMIN | SUPERVISOR | PERSONAL |
|---|:--:|:--:|:--:|
| `/finanzas` (cuentas) | ✅ | — | — |
| `/finanzas/movimientos` | ✅ | — (zona contable: solo ADMIN) | — |
| `/pagos/*` | ✅ | — | — |
| `/reportes` | ✅ | — | — |

### Cuenta

| Pantalla | ADMIN | SUPERVISOR | PERSONAL |
|---|:--:|:--:|:--:|
| `/cuenta` (propia) | ✅ | ✅ | ✅ |
| Rotar código de encargado (dentro de `/cuenta`) | ✅ | ✅ | — |
| `/usuarios` (nueva) | ✅ | — | — |

---

## 5. Matriz de acciones

Tres columnas de permiso: **libre** (el rol la ejecuta sin más), **con aprobación** (requiere el código de encargado, aunque el rol tenga el permiso), **prohibida**.

### Eventos

| Acción | ADMIN | SUPERVISOR | PERSONAL | Aprobación |
|---|:--:|:--:|:--:|---|
| `createEventAction` | libre | ✗ | ✗ | — |
| `updateEventAction` | libre | ✗ | ✗ | — |
| `rescheduleEventAction` | libre | ✗ | ✗ | — |
| Pasar a `SUSPENDIDO` (cancelar) | aprobación | ✗ | ✗ | sí |
| `deleteEventAction` | aprobación | ✗ | ✗ | **sí — hoy no existe** |
| `add/removeService`, `Provider`, `Staff`, `Bonificado` | libre | ✗ | ✗ | — |
| `setProviderCostAction` | libre | ✗ | ✗ | — |
| `setStaffActualAction` (horas reales) | libre | ✗ (alimenta el costo de personal) | ✗ | — |

### Consumos (el turno del personal)

| Acción | ADMIN | SUPERVISOR | PERSONAL | Aprobación |
|---|:--:|:--:|:--:|---|
| `startConsumosAction` | libre | libre | ✗ | — |
| `addConsumoAction` | libre | libre | **libre** | — |
| `removeConsumoAction` (anular) | aprobación | aprobación | aprobación | sí — ya existe |
| `closeConsumosAction` | libre | libre | ✗ | — |
| `cobrarConsumosInvitadoAction` | libre | libre | **libre** | — |
| `cobrarConsumosClienteAction` | libre | libre | ✗ | — |

> Este es el corazón del asunto: el mozo carga y cobra invitados sin fricción, pero **anular una línea ya cargada** sigue pidiendo al encargado. Es el fraude más barato de cometer y el que el código de encargado ya previene.

### Cobros y pagos

| Acción | ADMIN | SUPERVISOR | PERSONAL | Aprobación |
|---|:--:|:--:|:--:|---|
| `registrarCobroAction` (saldo del evento) | libre | ✗ (por ahora solo ADMIN) | ✗ | — |
| `anularCobroAction` (cobro del evento o de consumos) | aprobación | ✗ | ✗ | sí — contra-asiento EGRESO; el evento vuelve de estado o los consumos a pendientes |
| `pagarPrestadorAction`, `pagarPersonalAction`, `pagarCompraAction` | libre | ✗ | ✗ | — |
| `anularPagoAction` | aprobación | ✗ | ✗ | sí — ya existe |

### Catálogo, clientes, stock

| Acción | ADMIN | SUPERVISOR | PERSONAL | Aprobación |
|---|:--:|:--:|:--:|---|
| `create/update` de servicios, tipos, prestadores, personal | libre | ✗ | ✗ | — |
| `delete*` de catálogo | aprobación | ✗ | ✗ | **sí — hoy no existe** |
| `create/update/quickCreate` cliente | libre | ✗ | ✗ | — |
| `deleteClientAction` | aprobación | ✗ | ✗ | **sí — hoy no existe** |
| `create/updateInsumoAction` | libre | ✗ | ✗ | — |
| `adjustStockAction` (ajuste/merma) | libre | libre | ✗ | — |
| `create/update/deleteCompraAction` | libre | ✗ | ✗ | — |

### Finanzas

| Acción | ADMIN | SUPERVISOR | PERSONAL | Aprobación |
|---|:--:|:--:|:--:|---|
| `create/update/deleteAccountAction` | libre | ✗ | ✗ | — |
| `createMovementAction` | libre | ✗ | ✗ | — |
| `update/deleteMovementAction` | aprobación | ✗ | ✗ | **sí — hoy no existe** |

**Resumen de huecos nuevos a cubrir**: cancelar evento, borrar evento, borrar catálogo, borrar cliente, editar/borrar movimiento.

> Los movimientos que genera un flujo (cobros, pagos, cobros de consumos, anulaciones) **no se editan ni se borran desde Movimientos**: se corrigen anulándolos en su origen (`lib/finanzas/movementLock.ts`).

**"Aprobación" significa**: usuario + código personal de un `SUPERVISOR`/`ADMIN` activo (ver §2.1), registrado en la auditoría como `approvedByUserId`.

---

## 6. Dónde se aplica el control

Tres capas, y **las tres son obligatorias**. Ocultar el botón no es seguridad.

1. **Proxy** (`proxy.ts`) — gate de navegación por prefijo de ruta. Barato y primero. Un rol sin acceso recibe 404.
2. **Server Actions** — `requireRole(["ADMIN"])` al principio de cada action, igual que hoy `requireSession()`. **Esta es la capa que realmente protege**: una action es un endpoint HTTP, accesible sin pasar por la UI.
3. **UI** — nav filtrado por rol, botones ocultos, bloques financieros condicionados. Es UX, no seguridad.

Patrón sugerido, para que el permiso sea declarativo y auditable de un vistazo:

```ts
// lib/auth/permissions.ts — única fuente de verdad
export const PERMISSIONS = {
  "evento.cancelar": { roles: ["ADMIN", "SUPERVISOR"], approval: true },
  "evento.eliminar": { roles: ["ADMIN"], approval: true },
  "consumo.cargar":  { roles: ["ADMIN", "SUPERVISOR", "PERSONAL"], approval: false },
  // …
} as const;

// en cada action
await requirePermission("evento.cancelar", { managerCode });
```

Ventaja: la matriz de este documento vive en **un** archivo TypeScript, y un test recorre `PERMISSIONS` verificando que toda action declarada esté cubierta.

---

## 7. Auditoría

Con roles, "quién hizo qué" deja de ser opcional. Hoy hay auditoría parcial y sin autor: `RemovedConsumo`, `RemovedEventLine`, `ReversedPayment` guardan qué y por qué, **no quién**.

Propuesta: agregar `actorUserId` + `approvedByUserId` a esas tres tablas, y un `AuditLog` genérico para las operaciones nuevas (cancelación de evento, cambios de rol, alta/baja de usuarios).

---

## 8. Fases y paralelización

### Grafo de dependencias

```
          ┌─────────────────────────────────┐
          │ F0  Usuarios, roles y sesión    │  ← cuello de botella, va sola
          └───┬──────────┬──────────┬───────┘
              │          │          │
        ┌─────▼────┐ ┌───▼──────┐ ┌─▼─────────────┐
        │ F1 Rutas │ │ F2 Mapa  │ │ F3 Códigos    │   ← en paralelo (3 agentes)
        │  + nav   │ │ permisos │ │  por usuario  │
        └─────┬────┘ └───┬──────┘ └─┬─────────────┘
              │          │          │
              └──────┬───┴──────────┘
                     │
        ┌────────────▼──────────────┐
        │ F4 Huecos de aprobación   │   ← necesita F2 (mapa) y F3 (aprobación)
        └────────────┬──────────────┘
                     │
        ┌────────────▼──────────────┐
        │ F5 Auditoría con autor    │
        └───────────────────────────┘

  F6 Harness e2e multi-rol  ← arranca apenas F0 define los roles, corre en paralelo a todo
```

### Qué entra en cada una

| Fase | Entregable | Archivos que toca | ¿Paralelizable? |
|---|---|---|---|
| **F0** ✅ | `UserRole`, `User.role/active/name`, JWT `sub`+`role`, `getCurrentUser()`, `/usuarios` (`approvalCodeHash` pasa a F3, que es donde se usa) | `prisma/schema.prisma`, `lib/auth/*`, `proxy.ts`, `app/(dashboard)/usuarios/` | **No.** Todo depende de esto |
| **F1** ✅ | Gate de rutas por rol en `proxy.ts`, nav filtrado, 404 en lo ajeno | `proxy.ts`, `components/dashboard/SidebarNav.tsx` | Sí |
| **F2** ✅ | `lib/auth/permissions.ts` + `requirePermission()` en las 57 actions | los 20 `actions.ts` | Sí, pero **partir por dominio** (ver abajo) |
| **F3** ✅ | Código por usuario, `Event.supervisorId`, diálogo usuario+código, rate limit por usuario | `lib/auth/managerCode*`, `components/ui/confirm-dialog.tsx`, consumos y pagos | Sí |
| **F4** ✅ | Cancelar evento (motivo + auditoría), borrar evento/catálogo/cliente, editar/borrar movimiento | eventos, clientes, catálogo, finanzas | Después de F2 y F3 |
| **F5** ✅ | `actorUserId`/`approvedByUserId` en las 3 tablas de auditoría, `AuditLog`, pantalla de consulta | auditoría transversal | Última |
| **F6** ✅ | 3 `storageState` (admin/supervisor/personal), fixtures por rol, specs de negativa | `e2e/` completo | Sí, desde el día 2 |

### Cómo repartirlo sin pisarse

El riesgo no es la lógica, son los **conflictos de archivo**:

- **`prisma/schema.prisma` y las migraciones**: las migraciones son una secuencia ordenada por timestamp. Dos agentes creando migraciones en paralelo generan un merge horrible. **Regla: solo F0 y F3 tocan el schema, y F3 espera a que F0 esté mergeada.**
- **Las 57 actions**: F2 las toca todas. Si se parte, partir **por dominio** (eventos / consumos / catálogo / finanzas), no por archivo suelto — un agente por carpeta, sin solapamiento.
- **`lib/auth/permissions.ts`**: lo crea F2 primero como archivo completo (la matriz de §5 ya está escrita); recién después los agentes de dominio lo consumen. Si varios lo editan, conflicto asegurado.

Cada agente trabaja en su **worktree git aislado** y abre su propio PR contra `main`. Cada PR cierra con `npm test` + `npm run test:e2e` en verde.

### Reparto sugerido

| Ola | Agentes | Trabajo |
|---|---|---|
| **1** | 1 | F0 sola, hasta mergear |
| **2** | 3 | F1 · F2-core (crear `permissions.ts` + aplicar a eventos/consumos) · F3 |
| **3** | 3 | F2-catálogo · F2-finanzas · F6 |
| **4** | 2 | F4 · F5 |

Diez PRs en cuatro olas, contra uno secuencial. El ahorro real está en las olas 2 y 3.

---

## 9. Riesgos

- **Fase 0 toca auth entero.** El reset por código y por mail asumen un único usuario; hay que decidir a quién aplican cuando hay varios (propuesta: el mail identifica al usuario, el código de encargado solo sirve para el propio).
- **El suite e2e hoy tiene un solo `storageState`.** Pasar a tres multiplica el setup y algunos specs van a necesitar elegir rol explícitamente.
- **`PERSONAL` con acceso a `/eventos` filtrado por "hoy"** implica una query nueva y decidir qué pasa con eventos de varios días.
- **Migración de datos**: el usuario existente pasa a `ADMIN`; no hay dato viejo que reinterpretar.

---

## 10. Decisiones tomadas

1. **Tres roles**: `ADMIN`, `SUPERVISOR`, `PERSONAL`.
2. **Aprobación por código personal**, uno por supervisor — no por credencial de login. El evento queda a cargo del supervisor que lo inició; otro supervisor puede autorizar con **usuario + su código**, sin que el evento cambie de dueño, y la auditoría registra quién aprobó.
3. **`PERSONAL` ve precios de venta** de insumos (los necesita para cobrar invitados). No ve costos ni rentabilidad.
4. **Ejecución en olas paralelas** con un agente por fase y worktrees aislados (§8).
5. **El supervisor opera, no vende** (decisión del dueño, dic-2026): sin clientes, catálogo, alta/edición/cancelación de eventos ni cobro del saldo; ve los eventos confirmados de hoy en adelante y el calendario sin entrar a los eventos.
