---
name: test-standards
description: >
  Defines spec-file standards for Playwright tests: imports, describe/test
  structure, naming, tags, test.step usage, assertion posture, data-driven loop
  shape, and cleanup expectations. Use when creating or reviewing test files.
  Route test data placement to data-strategy, page object design to page-objects, and locator details to
  selectors.
---

# Test Standards Skill

## Scope

This skill owns the structure of `tests/**` files. It deliberately does not
redefine deeper rules from specialized skills:

- Factory vs static data decisions: use `data-strategy`.
- Page object methods, locators, and fixture registration: use `page-objects`
  and `fixtures`.
- Locator priority and UI exploration: use `selectors` and `playwright-cli`.

`e2e/CLAUDE.md` remains the orchestrator; paths below are relative to `e2e/`. This skill is the deep rule set for test
shape only.

---

## Test File Structure

```typescript
// tests/{area}/functional/[name].spec.ts
// tests/{area}/e2e/[name].spec.ts

import { expect, test } from '../../../fixtures/pom/test-options';
import { Messages } from '../../../enums/app/messages';
import { generateClient } from '../../../test-data/factories/clientes/client.factory';

test.describe('Feature or page name', () => {

  // One test = one user scenario
  test(
    'should <expected outcome> when <condition>',
    { tag: '@regression' },  // ← tag is an OPTIONS OBJECT, never appended to name string
    async ({ clienteFormPage }) => {

      await test.step('Given: setup context', async () => {
        // preconditions
      });

      await test.step('When: user performs action', async () => {
        // action
      });

      await test.step('Then: verify outcome', async () => {
        // assertion
      });
    }
  );
});
```

---

## Naming Rules

| Item | Convention | Example |
|---|---|---|
| File | `[name].spec.ts` | `login.spec.ts` |
| Describe block | Feature or page name, no tag | `'Clientes — CRUD'` |
| Test name | `'should <outcome> when <condition>'` | `'should reject submission when the name is empty'` |
| Step | `'Given/When/Then: ...'` | `'When: user submits login form'` |

---

## Tagging Rules

Each test has exactly **ONE** tag passed as an options object — never appended to the test name string.

```typescript
// ✅ CORRECT — tag as options object
test(
  'should create a client and show it in the list',
  { tag: '@smoke' },
  async ({ clienteFormPage, clientesListPage }) => { ... }
);

// ❌ WRONG — tag appended to name string
test('should create a client @smoke', async () => { ... });

// ❌ WRONG — tag on describe block
test.describe('Clientes @smoke', () => { ... });

// ❌ WRONG — multiple tags
test('name', { tag: ['@regression', '@smoke'] }, async () => { ... });
```

### Valid tags

| Tag | When to use |
|---|---|
| `@smoke` | Critical happy-path, runs on every deploy |
| `@sanity` | Quick sanity check subset |
| `@regression` | Full regression suite |
| `@e2e` | End-to-end user flow |
| `@destructive` | Tests that mutate or delete state — heaviest tag, always wins, never combined |

`@functional` and `@api` are **forbidden**. `@destructive` tests MUST include `afterEach`/`afterAll` to revert state.

---

## Assertion Rules

```typescript
// ✅ Web-first — auto-wait built in
await expect(locator).toBeVisible();
await expect(locator).toContainText(Messages.SAVED);
await expect(locator).toBeEnabled();
await expect(page).toHaveURL(/\/clientes$/);

// ❌ No auto-wait, no retry
const visible = await locator.isVisible();
expect(visible).toBe(true);

// ❌ waitForTimeout
await page.waitForTimeout(3000);
```

---

## Data-Driven Tests

Use `for...of` when generating tests from data. Never use `forEach` in test
files because it hides async flow and produces worse reports.

The data source itself belongs to `data-strategy`: use Faker factories for
happy-path payloads, `test-data/static/util/*.ts` for invalid values shared across
areas, and `test-data/static/{area}/*.ts` for domain-specific
invalid or boundary sets.

```typescript
import { InvalidMoney } from '../../../test-data/static/util/money';

for (const { value, message } of Object.values(InvalidMoney)) {
  test(
    `should show "${message}" when the amount is ${value}`,
    { tag: '@regression' },
    async ({ page }) => {
      // fill the amount through the page object, submit, then:
      await expect(page.getByText(message)).toBeVisible();
    }
  );
}
```

---

## test.step() Requirements

Use named `test.step()` blocks with Given/When/Then for multi-action tests so
reports tell a readable story.

Mandatory cases:

- Flows with setup/action/assertion phases that would otherwise be hard to
  debug from the report.

For tiny one-action/one-assertion tests, steps are recommended but not required
unless `CLAUDE.md` or the relevant specialized skill says otherwise.

```typescript
// ✅ Steps for UI tests
await test.step('Given: user is on the login page', async () => {
  await loginPage.open();
});

await test.step('When: user submits invalid credentials', async () => {
  await loginPage.login('bad@email.com', 'wrongpassword');
});

await test.step('Then: error message is displayed', async () => {
  await expect(loginPage.errorMessage).toBeVisible();
});

```

---

## Cleanup And Isolation

Tests must be independent. They run serially against a database rebuilt for each
run, so rows a test creates need no cleanup, but later specs do see them.

- Use `test.beforeEach` for per-test setup instead of shared mutable state.
- Use `test.afterEach` or `test.afterAll` for cleanup when a test changes
  shared state, such as seeded records or a user's password.
- Tests tagged `@destructive` must include cleanup hooks that revert the state
  change.
- Reusable setup/teardown needed by 3+ spec files belongs in
  its own fixture file; load the `fixtures` skill before adding it.

---

## Verification

After adding or modifying a test file:

```bash
npm run test:e2e -- e2e/tests/{area}/path/to/affected.spec.ts
```

If the project has existing lint/typecheck scripts, run the affected checks too.
If the test fails or behaves unexpectedly, load `debugging`; do not suppress
expectations, increase timeouts, or remove coverage to make the result green.

---

## Anti-Patterns (NEVER)

```typescript
// ❌ Import from @playwright/test directly
import { test } from '@playwright/test';

// ❌ Tag on describe
test.describe('Login @smoke', () => { });

// ❌ Multiple tags
test('name', { tag: ['@regression', '@smoke'] }, async () => { });

// ❌ Hardcoded strings
await expect(page.getByText('Guardado')).toBeVisible();
// ✅ Use enum: Messages.SAVED

// ❌ No steps — unreadable failure reports
test('create client', { tag: '@smoke' }, async ({ clienteFormPage }) => {
  await clienteFormPage.openNew();
  await clienteFormPage.fill(generateClient());
  await clienteFormPage.submit();
});

// ❌ forEach instead of for...of
Object.values(InvalidMoney).forEach(({ value }) => {
  test(`fails for ${value}`, async () => { });
});
```

---

## Related Skills
- `page-objects` — where UI actions come from
- `fixtures` — setup/teardown fixtures and the single test import point
- `data-strategy` — factories and static test data
- `selectors` — locator priority and UI exploration
- `debugging` — required when a modified test fails
