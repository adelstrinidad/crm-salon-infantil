---
name: enums
description: >
  Teaches how to define, locate, and use enum source-of-truth files under
  enums/{area}/ and enums/util/. Use when adding or updating UI
  routes, reusable UI messages, storage-state paths, roles, status values,
  error codes, or any repeated string literal that should not live in tests.
---

# Enums Skill

## Context

`e2e/CLAUDE.md` makes `enums/**` the source of truth for repeated strings that are
not test data:

- route paths
- reusable UI messages
- storage-state paths
- roles and shared app constants
- repeated status or error-code values

This skill owns where those values live and how they are consumed. If you are
changing an existing enum key/value, use `refactor-values` for impact analysis.
If the value is payload data or invalid test data, use `data-strategy` instead.

---

## Where Enums Live

```text
enums/
├── {area}/
│   └── [name].ts
└── util/
    └── [name].ts
```

Resolve `{area}` with `ls enums` before creating or importing files.

---

## Current Pattern

| File | Enums |
|---|---|
| `enums/app/routes.ts` | `Routes` |
| `enums/app/messages.ts` | `Messages`, `RoleLabel`, `NavLabel` |
| `enums/app/event.ts` | `EventStateLabel`, `MovementTypeLabel` |
| `enums/util/storage.ts` | `StorageStatePaths` |

Keys are English `UPPER_SNAKE_CASE`, except names taken from the app's own
routes and states. Values are the Spanish UI text or the route.

---

## Usage

```typescript
// in a page object: pages/clientes/clientes-list.page.ts
import { Routes } from "../../enums/app/routes";
await this.page.goto(Routes.CLIENTES);   // relative to baseURL

// in a spec
import { Messages } from "../../../enums/app/messages";
await expect(page.getByText(Messages.SAVED)).toBeVisible();
```

---

## Rules

- Do not invent enum values. Confirm UI text with `playwright-cli` and routes
  against the folders in `app/`.
- Do not put credentials, base URLs, or tokens in enums. Use `process.env.*`.
- Do not put payload data or invalid test cases in enums. Use `test-data/**`.
- Do not duplicate an enum value in another constants file.
- When renaming or changing an existing value, load `refactor-values` and update
  every consumer.

---

## Anti-Patterns

```typescript
// Bad: route literal in a page object or spec
await page.goto('/clientes/nuevo');

// Bad: reusable UI message literal in a test
await expect(page.getByText('Guardado')).toBeVisible();

// Bad: credential in enum
export enum Users {
    PASSWORD = 'Password123!',
}

// Bad: test data in enum
export enum InvalidEmails {
    MISSING_AT = 'missing-at-sign.com',
}
```

---

## Related Skills

- `refactor-values` — safely changing existing enum keys or values
- `data-strategy` — factories and static test data
- `config` — environment variables and configuration
- `type-safety` — strict typing in the suite
