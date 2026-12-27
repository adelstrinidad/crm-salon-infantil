# Test Plan — Eventos (central aggregate)

**Routes:** `/eventos`, `/eventos/nuevo`, `/eventos/[id]`, `/eventos/[id]/editar`, `/eventos/[id]/presupuesto`
**Page objects:** `EventoFormPage`, `EventoEditPage`, `EventoDetailPage`
**Factory:** `generateEvento()` (+ `generateEmpleado` for staff flows)
**Key rules:** price is DERIVED from services − bonificados (no manual field);
providers/staff are costs only; edit page AUTOSAVES ("Guardado"); confirmed
RESERVADO events can't overlap → always use `uniqueSlot()`.
**Risks:** stateful dev.db + double-booking guard (unique slots); money pesos↔cents.

| # | Scenario | Tag | Status |
|---|----------|-----|--------|
| 1 | Payment lifecycle RESERVADO → SENADO → PAGADO (derived $10.000) | `@e2e` | ✅ automated |
| 2 | Staff: assign estimate → pending flag → log hours → clears → cost on detail | `@e2e` | ✅ automated |
| 3 | Staff editable on a PAGADO event, cost recomputes (6:30 → $19.500) | `@e2e` | ☐ todo (legacy) |
| 4 | save-hours button disabled at 0:00, enabled after time pick | `@regression` | ☐ todo (legacy) |
| 5 | Provider per-event cost snapshot + override → Pago prestadores owed | `@e2e` | ☐ todo |
| 6 | Bonificado lowers derived price (subtotal − bonificado) | `@regression` | ☐ todo |
| 7 | Presupuestar (quote) → appears under Presupuestados, Reservar converts | `@e2e` | ☐ todo |
| 8 | Edit autosave: change notes/estado → "Guardado" persists on reload | `@regression` | ☐ todo |
| 9 | Created event appears on the Calendario | `@e2e` | ☐ todo |
| 10 | Running event: log real hours from the detail page's Personal table ("Registrar") → flag clears → "Finalizar evento" → Cerrado | `@e2e` | ✅ automated |
| 11 | SUPERVISOR logs hours, the finalize dialog lists what is pending (consumos abiertos) and warns only the admin can finish it later; after confirming lands on /eventos; admin sees Cerrado | `@e2e` | ✅ automated |
| 12 | Closed event with a partial cobro: detail shows "Cerrado" + "Saldo $X"; the list's "Cobro: Con saldo pendiente" filter finds it with the same badge; after collecting the rest it reads "Pagado" and drops out of the filter | `@e2e` | ✅ automated |
| 13 | Calendar chip of a running/closed event that still owes shows the "Saldo $X" marker, and a started/past event missing hours shows the "Falta registro de horas" marker (key next to the legend) | `@regression` | ☐ todo (rules covered by unit tests of paymentStatus / hoursPending; checked manually with a layout probe) |
| 14 | Closed event finalized without hours: the list's "Personal: Falta registro de horas" filter finds it (Cerrado + Falta registro); after logging the hours it drops out | `@e2e` | ✅ automated |
| 15 | A paid prestador line can't be removed until its payment is annulled; the edit page says why | `@e2e` | ✅ automated |
| 16 | Adding a service to a fully paid event takes it back to Señado, and a later autosave keeps it | `@e2e` | ✅ automated |
| 17 | Raising a service's catalog price leaves an existing event's price as agreed; a new event takes the new price | `@e2e` | ✅ automated |

**Out of scope:** API-level (server actions only).
