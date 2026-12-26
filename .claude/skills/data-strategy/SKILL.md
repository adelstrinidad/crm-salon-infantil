---
name: data-strategy
description: >
  Teaches where test data belongs in this Playwright scaffold: Faker factories
  for dynamic happy-path payloads, test-data/static/util files for invalid values
  shared across areas, test-data/static/{area} files for domain-specific invalid or
  boundary sets, and inline values only for one-test-only boundaries. Use when
  creating factories, static test data, data-driven tests, or removing
  hardcoded test content.
---

# Data Strategy Skill

## Context

`e2e/CLAUDE.md` defines the data sources of truth (paths are relative to `e2e/`):

1. Dynamic happy-path data lives in `test-data/factories/{area}/`.
2. Invalid values shared across areas live in `test-data/static/util/*.ts`.
3. Domain-specific invalid or boundary sets live in
   `test-data/static/{area}/*.ts`.
4. One-test-only boundary values may stay inline in the spec.

This skill owns data placement and factory/static-data shape. Spec structure is
owned by `test-standards`; enum values are owned by `enums`.

---

## Critical

- Never hardcode happy-path test content in specs.
- Never use `Math.random()` for test data. Use Faker through a factory.
- Never store static test data as JSON. Use `.ts` files with `as const` exports.
- Never invent externally constrained IDs. Fetch them in setup or pass them into
  the factory as references.
- Never move route paths, UI messages, roles, or storage-state
  paths into test data. Those belong in `enums/**`.

---

## Where Data Lives

```text
test-data/
├── factories/
│   └── {area}/
│       └── [name].factory.ts
└── static/
    ├── util/
    │   └── money.ts
    └── {area}/
        └── [name].ts
```

Resolve `{area}` with `ls test-data/factories` and `ls test-data/static` before
creating or importing files.

---

## Factory Pattern

Factories generate valid happy-path form data, typed with the form type that the
page object exports. Names carry a unique token, because specs in a run share one
database.

```typescript
// test-data/factories/clientes/client.factory.ts
import { faker } from "@faker-js/faker";
import type { ClienteFormData } from "../../../pages/clientes/cliente-form.page";

export function generateClient(overrides?: Partial<ClienteFormData>): ClienteFormData {
  const token = `${Date.now()}${faker.number.int({ min: 100, max: 999 })}`;
  return {
    name: `E2E ${faker.person.lastName()} ${token}`,
    phone: faker.phone.number(),
    email: faker.internet.email().toLowerCase(),
    ...overrides,
  };
}
```

Use overrides for scenario-specific values:

```typescript
const client = generateClient({ email: undefined });
```

---

## Static Data Pattern

Use static data for invalid and boundary sets that are intentionally curated and
reused by tests.

```typescript
// test-data/static/util/money.ts
export const InvalidMoney = {
  TOO_MANY_DECIMALS: { value: "1.234", message: "Monto inválido (hasta 2 decimales)" },
  NEGATIVE: { value: "-5", message: "No puede ser negativo" },
  ZERO: { value: "0", message: "Debe ser mayor a 0" },
} as const;
```

Pair each invalid value with the message the form shows for it.

---

## Inline Boundary Values

Keep a value inline only when it exists for one test and is clearer beside the
assertion.

```typescript
const tooLongName = 'A'.repeat(256);
const client = generateClient({ name: tooLongName });
```

If the same invalid value or boundary appears in multiple files, move it to
`test-data/static/{area}/*.ts`.

---

## Decision Table

| Value type | Home |
|---|---|
| Valid random names, emails, payload fields | `test-data/factories/{area}/` |
| Valid payload with one scenario override | Factory call with `overrides` |
| Invalid values shared across areas | `test-data/static/util/*.ts` |
| Domain-specific invalid credentials, malformed IDs, boundary sets | `test-data/static/{area}/*.ts` |
| One-test-only boundary | Inline in the spec |
| Route, message, role, storage path | `enums/**` |
| Credentials | `.env.e2e`, read by `config/credentials.ts` |
| Event start/end | `uniqueSlot()` from `helpers/util/slot.ts` |

---

## Anti-Patterns

```typescript
// Bad: hardcoded happy-path data in a spec
const client = { name: 'Cliente de prueba', phone: '1234' };

// Bad: random data outside a factory
const email = `${Math.random()}@example.com`;

// Bad: static data in JSON
// test-data/static/util/money.json

// Bad: route treated as test data
export const LOGIN_PATH = '/login';
```

---

## Related Skills

- `test-standards` — how data-driven tests are structured
- `type-safety` — typing factories
- `enums` — route, message, role, and storage constants
- `refactor-values` — migrating existing hardcoded values safely
