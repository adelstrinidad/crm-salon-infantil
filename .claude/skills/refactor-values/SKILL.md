---
name: refactor-values
description: >
  Refactor existing hardcoded values, enum keys/values, route
  constants, UI messages, storage-state paths, Faker factory defaults, and
  test-data/static values in an established Playwright scaffold. Use when a
  project already has tests and framework files, and a value must be renamed,
  moved to the correct source of truth, deduplicated, or migrated according to
  CLAUDE.md rules without breaking consumers.
---

# Refactor Values Skill

## Context

Use this skill when the codebase already exists and the task is to refactor
values safely. The goal is not just "replace strings"; it is to preserve the
scaffold's sources of truth while updating every consumer that depends on the
value.

`e2e/CLAUDE.md` is the authority (paths below are relative to `e2e/`):

- Credentials come from `.env.e2e` through `config/credentials.ts`; the base URL
  comes from `playwright.config.ts`.
- Routes, UI messages, roles, and storage-state paths come from
  `enums/{area}/*` or `enums/util/*`.
- Dynamic happy-path data comes from `test-data/factories/{area}/`.
- Invalid values shared across areas live in `test-data/static/util/*.ts`.
- Domain-specific invalid or boundary sets live in `test-data/static/{area}/*.ts`.
- Static data files are TypeScript with `as const` exports. JSON is forbidden.

Refactoring values is cross-cutting. Always inventory before editing, then
verify with TypeScript, linting, and the affected tests.

---

## Critical

- Never invent enum values, route paths, UI messages, storage
  paths, credentials, or environment variable names.
- Never hardcode secrets, base URLs, routes, reusable UI
  messages, storage-state paths, or repeated test data in spec files.
- Never replace a dynamic factory value with a static fixture unless the value
  is an intentional boundary, invalid case, or externally constrained reference.
- Never move static data to JSON. Use `.ts` with `as const` exports.
- Never update only the declaration. Search and update all consumers, including
  tests, factories, schemas, helpers, fixtures, page objects, setup files, and
  docs/examples in `.claude/skills/` when relevant.
- Never loosen schemas, add `any`, suppress test failures, or skip tests just to
  make a refactor pass.

---

## Phase 1: Classify The Value

Before changing code, decide what kind of value it is and where it belongs.

| Value kind | Source of truth |
|---|---|
| Credentials | `.env.e2e`, read by `config/credentials.ts` |
| UI route path | `enums/app/routes.ts` (`Routes`) |
| UI message or reusable visible copy | `enums/app/messages.ts` (`Messages`) |
| Role, permission, shared app enum | `enums/util/*` or `enums/{area}/*` |
| Storage-state path | `enums/util/storage.ts` (`StorageStatePaths`) |
| Happy-path payload values | `test-data/factories/{area}/` with Faker |
| Invalid values shared across areas | `test-data/static/util/*.ts` |
| Domain invalid or boundary values | `test-data/static/{area}/*.ts` |
| One-test-only boundary | Inline in the spec, with a clear name if helpful |

If the value belongs to UI behavior and the current text/path is unknown,
explore with `playwright-cli` only.

---

## Phase 2: Inventory Impact

Resolve real folder names before touching files. Do not use the literal
placeholder `{area}`.

```bash
ls enums
ls test-data/factories
ls test-data/static
rg "old literal or key"
rg "EnumName|CONSTANT_NAME|factoryFunctionName"
```

Check the likely consumers:

- `tests/**`
- `pages/**`
- `fixtures/**`
- `helpers/**`
- `config/**`
- `enums/**`
- `test-data/**`
- `.claude/skills/**` if the skill documentation contains stale examples

For non-trivial changes, propose scope before editing:

```text
I found OLD_VALUE in:
- enums/app/messages.ts: declaration
- pages/eventos/evento-edit.page.ts: locator text
- tests/eventos/e2e/event-lifecycle.spec.ts: assertion

I will keep the value in Messages, update consumers to import it,
and run typecheck/lint plus the affected spec.
```

---

## Phase 3: Refactor By Scenario

### Rename Or Change An Enum Value

Use this for routes, messages, roles, and storage-state paths.

```typescript
// enums/app/routes.ts
export enum Routes {
  CLIENTES = "/clientes",
  CLIENTES_NUEVO = "/clientes/nuevo",
}
```

Consumers import the enum rather than repeating the string:

```typescript
import { Routes } from "../../enums/app/routes";

await this.page.goto(Routes.CLIENTES);
```

When changing enum keys, update every reference to the key. When changing enum
values, confirm the new value with UI exploration first.

### Move Repeated Hardcoded Test Content

If the value is reusable happy-path data, move it to a Faker factory.

```typescript
// test-data/factories/clientes/client.factory.ts (shortened)
export function generateClient(overrides?: Partial<ClienteFormData>): ClienteFormData {
  const token = `${Date.now()}${faker.number.int({ min: 100, max: 999 })}`;
  return { name: `E2E ${faker.person.lastName()} ${token}`, ...overrides };
}
```

If the value is invalid or boundary data reused across tests, move it to
`test-data/static/{area}/*.ts`.

```typescript
// test-data/static/util/money.ts (shortened)
export const InvalidMoney = {
  NEGATIVE: { value: "-5", message: "No puede ser negativo" },
} as const;
```

Check `test-data/static/util/` for an existing set before adding one.

### Preserve Intentional Inline Boundaries

Do not over-extract values that are meaningful only inside one test.

```typescript
const tooLongName = 'A'.repeat(256);
const client = generateClient({ name: tooLongName });
```

Inline is acceptable when the value is a local boundary, an invalid-type case
that is clearer beside the assertion, or a one-off nonexistent ID in a single
test. If it appears in multiple files, extract it.

### Refactor Factory Defaults

Factory defaults must remain dynamic. References to other records, such as the
client or service of an event, are passed into the factory from setup or taken
from `Seeded` in `config/timeouts.ts`, not invented inside it.

Do not replace Faker-generated fields with repeated literal strings such as
`'Test Product'`, `'test@example.com'`, or `'password123'`.

---

## Phase 4: Update Consumers Safely

Use structural updates where possible:

- Replace imports before replacing usages.
- Prefer enum references over duplicated literals.
- Prefer existing factory functions over creating parallel helpers.
- Keep relative import style consistent with neighboring files.
- Preserve test tags, `test.step()` structure.

After editing, re-run `rg` for the old key and old literal:

```bash
rg "old literal"
rg "OLD_ENUM_KEY"
```

Zero matches is not always required for docs or migration notes, but every
remaining match must be intentional.

---

## Phase 5: Verification

Run the smallest useful verification set, expanding if the refactor touches
shared files.

```bash
npx tsc --noEmit
npm run lint
npm run test:e2e -- e2e/tests/{area}/path/to/affected.spec.ts
```

If any affected Playwright test fails, load the `debugging` skill and fix the
failure. Do not suppress expectations, increase timeouts, or remove coverage.

Before reporting complete, confirm:

- The value now lives in the correct source-of-truth folder.
- All consumers import/use the source of truth.
- No forbidden hardcoded values were introduced.
- Static data remains `.ts` with `as const`.
- Factories still produce dynamic happy-path data.
- Spec files still import `test` and `expect` from
  `fixtures/pom/test-options.ts`.
- Affected checks were run or any inability to run them is reported.

---

## Anti-Patterns

```typescript
// Bad: route literal in a page object or spec
await page.goto('/clientes');

// Bad: repeated visible message in a page object or test
await expect(page.getByText('Guardado')).toBeVisible();

// Bad: static happy-path data replacing Faker-generated values
const client = { name: 'Cliente de prueba', email: 'test@example.com' };

// Bad: JSON static data
// test-data/static/util/money.json

// Bad: old and new sources of truth coexisting
export enum Routes {
  CLIENTES = '/clientes',
}
export const CLIENTES_PATH = '/clientes';
```

---

## Related Skills

- `data-strategy` — choosing factory vs static TS vs inline boundary values
- `enums` — enum organization and usage conventions
- `test-standards` — spec imports, tags, steps, and assertions
- `debugging` — required when affected tests fail after the refactor
