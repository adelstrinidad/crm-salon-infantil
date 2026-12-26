---
name: fixtures
description: >
  Teaches how the fixture system works in this scaffold — how test-options.ts
  merges all fixture files, how to add a page object fixture, how the role
  session fixtures work, and when NOT to use fixtures. Use when
  the task involves adding a fixture, understanding the mergeTests pattern,
  creating setup/teardown, or deciding between a fixture and a beforeEach.
---

# Fixtures Skill

## Context

This suite merges two fixture files into a single import point:

```
fixtures/pom/test-options.ts          ← single import for all tests (do not add fixtures here)
  └── mergeTests(
        page-object-fixture.ts,               ← all page object fixtures live here
        ../session/guest-session-fixture.ts   ← guest, asSupervisor, asPersonal sessions
      )
```

Tests import ONLY from `fixtures/pom/test-options.ts`. Never import from the
individual fixture files directly in test files.

This skill owns fixture composition and setup/teardown fixture decisions. Page
object design belongs to `page-objects` and spec-file structure belongs to `test-standards`.

---

## The Two Fixture Files

### 1. `fixtures/pom/page-object-fixture.ts` — Page Objects

Every page object fixture lives here. Add to `FrameworkFixtures` type and
`base.extend<FrameworkFixtures>()`. Pattern is always the same:

```typescript
import { test as base } from '@playwright/test';
import { LoginPage } from '../../pages/auth/login.page';
import { ClienteFormPage } from '../../pages/clientes/cliente-form.page';

export type FrameworkFixtures = {
  loginPage: LoginPage;
  clienteFormPage: ClienteFormPage;
};

export const test = base.extend<FrameworkFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  clienteFormPage: async ({ page }, use) => {
    await use(new ClienteFormPage(page));
  },
});
```

No setup, no teardown — page objects are stateless. Just `new PageObject(page)`.

### 2. `fixtures/session/guest-session-fixture.ts` — Role Sessions

Extra browser contexts next to the default admin `page`, each with isolated
cookies: `guest` (logged out), `asSupervisor`, and `asPersonal`. Each one exposes
the page objects listed in its `RoleSession` type; add a page object there when a
spec needs it in another role.

---

## When to Use Each Pattern

| Situation | Use |
|---|---|
| Page object needed in test | `page-object-fixture.ts` |
| Same flow as another role, or logged out | `asSupervisor` / `asPersonal` / `guest` |
| Simple setup in one file | `beforeEach` / `afterEach` in the spec file |
| Multi-step setup reused across 3+ files | A new fixture file, merged in `test-options.ts` |

---

## How test-options.ts Works (Read-Only Pattern)

```typescript
// fixtures/pom/test-options.ts — DO NOT add fixtures here
import { mergeTests } from '@playwright/test';
import { test as pageObjectFixture } from './page-object-fixture';
import { test as guestSessionFixture } from '../session/guest-session-fixture';

const test = mergeTests(pageObjectFixture, guestSessionFixture);
const expect = test.expect;

export { test, expect };
```

This file is the merge point only. When you add a fixture to either
source file, it automatically becomes available in every test via this file.

---

## Adding a New Fixture — Decision Tree

```
Do tests in 3+ spec files need the same setup/teardown?
├── YES → Create fixtures/[category]/[name]-fixture.ts (see below)
└── NO  → Use beforeEach/afterEach inside the spec file

Is it a page object?
└── YES → Add to page-object-fixture.ts (always)

Is it a completely new category of fixture (not a page object, not a role session)?
└── YES → Create fixtures/[category]/[name]-fixture.ts
          Export test using base.extend<FixtureType>()
          Add to mergeTests() in test-options.ts
```

---

## Anti-Patterns (NEVER)

```typescript
// ❌ Add a page object fixture to test-options.ts directly
// test-options.ts is mergeTests() only

// ❌ Import from page-object-fixture.ts in a test
import { test } from '../../../fixtures/pom/page-object-fixture';

// ❌ Create a setup fixture for a single spec file
// Use beforeEach/afterEach instead
```

---

## Related Skills
- `page-objects` — what goes into page-object-fixture.ts
- `helpers` — pure utility functions (not fixtures)
- `test-standards` — how specs consume fixtures
