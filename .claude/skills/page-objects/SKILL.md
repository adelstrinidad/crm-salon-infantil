---
name: page-objects
description: >
  Teaches how to create, extend, and register Playwright Page Objects following
  the Dependency Injection pattern. Use when the task involves creating a new
  page object, adding locators or methods to an existing one, composing
  components, or registering fixtures in page-object-fixture.ts.
---

# Page Objects Skill

## Context

Page Objects encapsulate all locators and actions for a UI area. They are NEVER
instantiated manually inside tests. They are always injected via fixtures.

Registration goes in `fixtures/pom/page-object-fixture.ts` — NOT in `test-options.ts`.
`test-options.ts` merges all fixture files together via `mergeTests()` and is the
single import point for tests. Never import directly from fixture files in tests.

The AI must **explore the live page** with `playwright-cli` before generating
any locators. No guessing.

---

## File Locations

```
pages/{area}/[name].page.ts           ← page object
pages/components/[name].component.ts  ← reusable UI component
fixtures/pom/page-object-fixture.ts   ← registration (add here)
fixtures/pom/test-options.ts          ← single import point (do not modify for POM)
```

---

## Recipe

### Phase 1: Discover existing pages
```bash
ls pages/
ls pages/clientes/      # substitute real area name
cat fixtures/pom/page-object-fixture.ts   # see what's already registered
```

### Phase 2: Explore the live page
```bash
# Required before writing ANY locator — see playwright-cli skill
playwright-cli goto <URL>
playwright-cli snapshot
```

### Phase 3: Page Object Structure

```typescript
// pages/clientes/cliente-form.page.ts (shortened)
import { Locator, Page } from "@playwright/test";
import { Routes } from "../../enums/app/routes";

export type ClienteFormData = { name: string; phone?: string };

export class ClienteFormPage {
  constructor(private readonly page: Page) {}

  // ── LOCATORS (getters only — never assigned in constructor) ──────────────

  get nameInput(): Locator {
    return this.page.getByLabel("Nombre");
  }
  get phoneInput(): Locator {
    return this.page.getByLabel("Teléfono");
  }
  get submitButton(): Locator {
    return this.page.getByRole("button", { name: /Crear cliente|Guardar/ });
  }
  get errorMessage(): Locator {
    return this.page.getByText(/error|requerid|inválid/i);
  }

  // ── ACTION METHODS ───────────────────────────────────────────────────────

  /**
   * Open the new-client form.
   * @returns {Promise<void>}
   */
  async openNew(): Promise<void> {
    await this.page.goto(Routes.CLIENTES_NUEVO); // relative to baseURL
  }

  /**
   * Fill all provided fields.
   * @param {ClienteFormData} data - Client field values.
   * @returns {Promise<void>}
   */
  async fill(data: ClienteFormData): Promise<void> {
    await this.nameInput.fill(data.name);
    if (data.phone) await this.phoneInput.fill(data.phone);
  }

  /**
   * Submit the form and wait for the redirect to the client list.
   * @returns {Promise<void>}
   */
  async submit(): Promise<void> {
    await this.submitButton.click();
    await this.page.waitForURL(`**${Routes.CLIENTES}`);
  }
}
```

**Locator rules:**
- Locators MUST be getters — never assigned in the constructor
- Priority: `getByRole` → `getByLabel` → `getByPlaceholder` → `getByText` → `getByTestId`; no CSS or attribute selectors
- `getByTestId` uses Playwright's default attribute, `data-testid`
- NO JSDoc on locator getters — names are self-documenting
- JSDoc with `@param` / `@returns` on action methods only

### Phase 4: Component Composition

```typescript
// pages/components/sidebar.component.ts exists; compose it when a page needs it
import { SidebarComponent } from "../components/sidebar.component";

export class EjemploPage {
  readonly sidebar: SidebarComponent;

  constructor(private readonly page: Page) {
    this.sidebar = new SidebarComponent(page);
  }
}
```

### Phase 5: Register in page-object-fixture.ts

This is the ONLY file to modify for POM registration. Never touch `test-options.ts` for this.

```typescript
// fixtures/pom/page-object-fixture.ts (shortened)
import { test as base } from "@playwright/test";
import { ClienteFormPage } from "../../pages/clientes/cliente-form.page"; // ← add import

export type FrameworkFixtures = {
  clienteFormPage: ClienteFormPage; // ← add type
};

export const test = base.extend<FrameworkFixtures>({
  clienteFormPage: async ({ page }, use) => { // ← add fixture
    await use(new ClienteFormPage(page));
  },
});
```

`test-options.ts` picks it up automatically via `mergeTests()` — no changes needed there.

### Phase 6: Consume from test (ONLY valid pattern)

```typescript
// tests/clientes/functional/clientes-crud.spec.ts (shortened)
import { test, expect } from "../../../fixtures/pom/test-options";
import { generateClient } from "../../../test-data/factories/clientes/client.factory";

test.describe("Clientes — CRUD", () => {
  test(
    "should create a client and show it in the list",
    { tag: "@smoke" },
    async ({ clienteFormPage, clientesListPage }) => {
      const client = generateClient();

      await test.step("When the new-client form is filled and submitted", async () => {
        await clienteFormPage.openNew();
        await clienteFormPage.fill(client);
        await clienteFormPage.submit();
      });

      await test.step("Then the new client is findable in the list", async () => {
        await clientesListPage.search(client.name);
        await expect(clientesListPage.rowByName(client.name)).toBeVisible();
      });
    },
  );
});
```

---

## Anti-Patterns (NEVER)

```typescript
// ❌ Manual instantiation in test
const form = new ClienteFormPage(page);

// ❌ Import from @playwright/test directly
import { test } from '@playwright/test';

// ❌ Register in test-options.ts directly
// test-options.ts is for mergeTests() only

// ❌ Locator as constructor property (eager — breaks if element not present)
constructor(private page: Page) {
  this.saveButton = page.getByRole('button', { name: 'Save' }); // WRONG
}

// ❌ JSDoc on locator getter
/** The save button */ // WRONG — remove this
get saveButton(): Locator { ... }

// ❌ Hard wait
await page.waitForTimeout(2000);

// ❌ CSS class selector
page.locator('.btn-primary')

// ❌ No-op assertion
if (await locator.isVisible()) { ... }  // use expect().toBeVisible()
```

---

## Related Skills
- `selectors` — locator priority and exploration detail
- `playwright-cli` — live DOM exploration before writing locators
- `fixtures` — how test-options.ts merges all fixture files
