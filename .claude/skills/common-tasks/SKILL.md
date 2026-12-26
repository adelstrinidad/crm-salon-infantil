---
name: common-tasks
description: >
  Prompt templates for the Playwright suite under e2e/. Use when creating or
  extending a page object, spec, data factory, or fixture there. Not for
  application code in app/, components/, or lib/.
---

# AI Prompt Templates for Playwright Scaffold

This skill contains prompt templates for common development tasks. Use them as starting points when asking AI to generate code for this repository, and delegate to the specialized skills for the deep rules of each category.

---

## Guardrails

`e2e/CLAUDE.md` owns the rules for the suite. Paths below are relative to `e2e/`. This skill keeps only the prompt-level
reminders needed while generating artifacts:

- Resolve every `{area}` placeholder with `ls` before writing paths.
- Spec files import `test` and `expect` from `fixtures/pom/test-options.ts`.
- Values come from the right source of truth: `process.env.*`, `enums/**`,
  `test-data/factories/**`, or `test-data/static/**`.
- UI work requires `playwright-cli` exploration before selectors or page objects.
- The app has no REST API: don't create API tests, `apiRequest`, or response schemas.
- After modifying tests, run affected tests. For release readiness, load
  `quality-gates`.

---

## Instructions

### Phase 1: Identify the task category

Match the user's request to one of the categories below. Each category has a dedicated prompt-template section later in this file and a specialized skill with the deep rules.

| Category | Template section | Specialized skill(s) |
|---|---|---|
| Coverage plan / suite balance | Test Strategy Tasks | `test-strategy`, `quality-gates` |
| Page object / component | Page Object Tasks | `page-objects`, `selectors`, `playwright-cli` |
| Functional / E2E test | Test Tasks | `test-standards`, `data-strategy` |
| Data factory | Data Factory Tasks | `data-strategy`, `type-safety` |
| Static test data | Data Factory Tasks → Static Test Data | `data-strategy` |
| Fixture | Fixture Tasks | `fixtures`, `helpers` |
| UI component | Component Tasks | `page-objects`, `selectors` |

### Phase 2: Discover the real area/path names

Every template below contains `{area}` as a placeholder. Before generating code, resolve it by running the relevant `ls` commands so paths and fixtures land in the right subdirectory.

| When you need... | Run |
|---|---|
| Page object location | `ls pages/` |
| Test location | `ls tests/` |
| Data factory location | `ls test-data/factories/` |
| Static data location | `ls test-data/static/` |
| Enum location | `ls enums/` |

### Phase 3: Select and customize the matching prompt template

Open the template section identified in Phase 1. Copy the block that matches the specific task, then replace every bracketed `[PLACEHOLDER]` and every `{area}` with concrete values from Phase 2. Leave no unreplaced placeholders in the final prompt.

### Phase 4: Load the specialized skill when you need deep rules

The templates intentionally stay shallow. When the task needs more than the template's bullets — e.g., selector exploration rules for a page object, or fixture composition patterns — load the specialized skill listed for that category in Phase 1 and follow it end-to-end. **Do not reimplement that skill's rules inline in your prompt.**

### Phase 5: Apply guardrails while generating

Re-read `e2e/CLAUDE.md` plus the specialized skill for the artifact before writing
code. Every generated file must obey the relevant hard-stop rules. If a template
and a specialized skill disagree, the specialized skill wins.

### Phase 6: Verify with the checklist

After generating code, confirm each box:

- [ ] Imports are from `fixtures/pom/test-options.ts` (never `@playwright/test` in specs)
- [ ] Paths, credentials, routes, messages, roles, and storage-state paths come from `process.env.*`, `enums/{area}/*`, or `enums/util/*` — nothing hardcoded
- [ ] Locators follow `getByRole` / `getByLabel` / `getByPlaceholder` / `getByText` / `getByTestId` — no XPath
- [ ] No `any` types
- [ ] No hard waits (`waitForTimeout`)
- [ ] No JSDoc on locator getters/methods (JSDoc only on action methods)
- [ ] Multi-action tests use `test.step` with Given/When/Then structure
- [ ] Each test has exactly ONE tag from `@smoke`, `@sanity`, `@regression`, `@e2e`, `@destructive` (never `@functional` or `@api`, never multiple)
- [ ] Tags live on individual tests, not on `test.describe()` blocks
- [ ] Tests that modify shared state are tagged **only** `@destructive` (which overrides any other importance tag)
- [ ] Happy-path test data uses factories; curated invalid values come from `test-data/static/util/` or `test-data/static/{area}/`
- [ ] A test skipped for a known bug has `test.skip` + `// FIXME:` and a reason, never silent omission
- [ ] No explore-only or throwaway test files committed

### Phase 7: Run the affected tests and confirm zero failures

**MANDATORY:** After adding or modifying any test files, run the affected tests and confirm they all pass before marking the task complete. Do not finish the task with failing tests.

Run a specific test file:
```bash
npm run test:e2e -- e2e/tests/clientes/functional/clientes-crud.spec.ts
```

Run multiple files:
```bash
npm run test:e2e -- e2e/tests/compras/functional e2e/tests/compras/e2e
```

Run by tag (useful when adding tests to an existing suite):
```bash
npm run test:e2e -- --grep @smoke
```

Run the full e2e suite (`npm test` runs only the Vitest unit and integration tests):
```bash
npm run test:e2e
```

**Failure protocol:**
1. **Read the error** — Playwright error messages identify the failing locator, assertion, or timeout.
2. **Investigate with the right tool** — Load the `debugging` skill for the failure-mode taxonomy and the right Playwright tool per failure (UI Mode for interactive replay, Trace Viewer for post-mortem, Inspector for breakpoint stepping, `npx playwright test <file> --reporter=html` for an HTML report).
3. **Fix the root cause** — Update the page object locator, action method, or assertion. Do not suppress the failure (no `try/catch` on `expect`, no timeout bumps, no silent `.skip`).
4. **Re-run** — Confirm the fix makes the test pass; for flake fixes, run 5x consecutively.
5. **Do not finish** until all newly added tests pass consistently.

### Phase 8: Apply quality gates when appropriate

For PR or release readiness, load `quality-gates` after implementation checks
are green. Do not turn local affected-test verification into a full release
gate unless the user asks for release readiness.

---

## Prompt Templates

Quick reference for where each artifact lives:

| Task | Key Files | Primary Tool / Fixture |
|---|---|---|
| Add page object | `pages/{area}/` | `page-object-fixture.ts` |
| Add test | `tests/{area}/` | `test-options.ts` |
| Add data factory | `test-data/factories/{area}/` | Faker |
| Add component | `pages/components/` | N/A |

---

## Test Strategy Tasks

### Create A Coverage Plan

```
Create a coverage plan for [FEATURE].

Requirements:
- Load the test-strategy skill first.
- Identify risks and user-critical paths.
- Decide which scenarios belong in unit, integration, functional UI, or E2E.
- Identify destructive scenarios and required cleanup.
- Identify required quality gates before merge/release.
- Do not generate test code until the coverage plan is accepted.
```

---

## Page Object Tasks

> **Important:** Before generating page objects, read the `playwright-cli` skill (`.claude/skills/playwright-cli/SKILL.md`) and run `playwright-cli` in the terminal (`goto`, `snapshot`, etc.). Do not use IDE browser MCP, Cursor browser tools, or any substitute — orchestrator rule **No Substitute UI Exploration**. If the CLI cannot run, stop and notify the human.

### Add a New Page Object (With Exploration)

```
Create a new page object for [PAGE NAME].

First, run `ls pages/` to find the correct area subdirectory (e.g., clientes, eventos).

Then use playwright-cli to navigate to [URL] and explore the page to discover:
- Element roles, labels, and accessible names
- Form field structure and validation
- Button names and available actions
- Any dynamic content or loading states

Then generate the page object with:
- File location: pages/{area}/[name].page.ts  (use real area name from ls)
- Accurate semantic locators based on exploration
- NO JSDoc on locator getters/methods — names are self-documenting
- JSDoc with @param and @returns on action methods only
- Registration in fixtures/pom/page-object-fixture.ts
```

### Add a New Page Object (Without Exploration)

Use this when you already know the exact element structure:

```
Create a new page object for [PAGE NAME] with the following elements:
- [List of elements/locators needed]
- [Actions the page should perform]

Requirements:
- File location: pages/{area}/[name].page.ts  (run `ls pages/` first to find real area name)
- Use semantic locators (`getByRole > getByLabel > getByPlaceholder > getByText > getByTestId`)
- NO JSDoc on locator getters/methods
- JSDoc with @param and @returns on action methods only
- Register in fixtures/pom/page-object-fixture.ts
- Follow the pattern from pages/clientes/cliente-form.page.ts
```

### Add Locators to Existing Page

```
Add the following locators to [PAGE_NAME] page object:
- [Element 1]: [description]
- [Element 2]: [description]

Use getByRole() as the primary selector strategy.
Add getter methods following the existing pattern.
```

### Add Action Method to Page Object

```
Add an action method to [PAGE_NAME] page object:
- Method name: [methodName]
- Purpose: [what it does]
- Parameters: [list parameters]
- Wait for: [element state or URL]

Include proper return type and JSDoc comment.
```

---

## Test Tasks

> **Important:** Before generating UI tests, use `playwright-cli` (`goto`, `snapshot`, and follow-up commands as needed) to understand the actual steps and expected outcomes. Do not use browser/codegen substitutes.

### Create a Functional Test

Functional tests verify one feature or behaviour in isolation. Each test covers a single thing.

```
Create a functional test for [FEATURE]:
- Location: tests/{area}/functional/[name].spec.ts  (run `ls tests/` first)
- Import from fixtures/pom/test-options.ts
- Use factory data from test-data/factories/{area}/ — never hardcode test content
- Tag with exactly ONE tag: @smoke | @sanity | @regression — or @destructive
  if the test modifies shared state (destructive overrides and is the only tag)
- Structure with test.describe; use Given/When/Then test.step blocks for
  multi-action flows
- Use beforeEach for navigation/setup

Test scenarios:
1. [Scenario 1]
2. [Scenario 2]
```

### Create an E2E Test

E2E tests chain multiple features together in a single test that mirrors a complete real user journey.

```
First, run `ls tests/` to find the correct area subdirectory.

Then navigate through the full flow at [STARTING_URL] to discover:
- The complete sequence of steps from start to finish
- Elements and state at each milestone
- Final expected state

Then generate the test with:
- Location: tests/{area}/e2e/[name].spec.ts  (use real area name from ls)
- A SINGLE test covering the entire journey (not one test per step)
- Factory data from test-data/factories/{area}/
- Tag: @e2e
- Steps that chain naturally: setup → action → action → ... → final assertion
```

### Add Data-Driven Tests

```
Add data-driven tests to [TEST FILE] for [SCENARIO]:
- Use static data from test-data/static/{area}/[file].ts  (run `ls test-data/static/` first)
- Import the named `as const` export; never redeclare inline
- Loop outside test blocks to generate individual tests
- Each test should have descriptive name including test data

Test data structure (test-data/static/{area}/[file].ts):

export const CASES = [
    { description: '', input: '', expected: '' },
] as const;
```

---

## Data Factory Tasks

### Create a New Data Factory

```
Create a data factory for [DATA TYPE]:
- Location: test-data/factories/{area}/[name].factory.ts  (run `ls test-data/factories/` first)
- Use @faker-js/faker for data generation
- Type the payload with the page object's form type (e.g. ClienteFormData)
- Support overrides parameter for customization
- Keep externally constrained IDs as required refs passed into the factory

Fields to generate:
- [field1]: [faker method to use]
- [field2]: [faker method to use]
```

---

## Fixture Tasks

### Add a New Page Object Fixture

```
Create a new fixture for [PAGE OBJECT]:
- Location: fixtures/pom/page-object-fixture.ts (add to existing)
- Fixture name: [fixtureName]
- Purpose: [what page object it provides]

Requirements:
- Add type to FrameworkFixtures
- Add fixture with `async ({ page }, use) => { await use(new PageObject(page)); }`
- No separate fixture file needed for page objects
```

### Add a New Fixture Category

```
Create a new fixture category for [PURPOSE]:
- Location: fixtures/[category]/[name]-fixture.ts
- Fixture name: [fixtureName]
- Purpose: [what it provides]

Requirements:
- Export test using base.extend<FixtureType>()
- Export the fixture types
- Add cleanup logic if needed
- Merge into fixtures/pom/test-options.ts via mergeTests()
```

### Component Tasks

```
Create a component object for [COMPONENT NAME](e.g., header, a date picker, a dropdown, a modal, sidebar):
- Location: pages/components/[name].component.ts
- Elements: [list of elements]
- Actions: [list of actions]

The component should be composable into page objects. Follow the pattern from pages/components/sidebar.component.ts
```

Examples
Example 1: Add a new page and a functional test for it

Actions:
```
Phase 1 — Task categories: Page object + Functional test.
Phase 2 — Run ls pages/ and ls tests/ to resolve {area} (e.g., clientes).
Phase 3 — Copy Add a New Page Object (With Exploration) and Create a Functional Test templates; fill in [PAGE NAME], [URL], [FEATURE], scenarios.
Phase 4 — Load the playwright-cli skill for the exploration run; load page-objects for locator and registration rules; load test-standards for tagging and structure.
Phase 5 — Apply guardrails: getByRole first, no JSDoc on getters, one @smoke tag, factory data only.
Phase 6 — Walk the checklist.
Phase 7 — Run npm run test:e2e -- e2e/tests/{area}/functional/[name].spec.ts and confirm green.
```
