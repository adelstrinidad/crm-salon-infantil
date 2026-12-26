---
name: test-strategy
description: >
  Defines the QA automation strategy for this Playwright scaffold: test pyramid
  decisions, risk-based coverage, when to choose unit, integration, UI or E2E tests,
  smoke/sanity/regression scope, destructive-test policy, and release-readiness
  planning. Use when planning coverage, reviewing suite balance, deciding where
  a scenario belongs, or creating a test plan before implementation.
---

# Test Strategy Skill

## Context

This skill answers "what should we test, at which layer, and why?" It does not
own spec syntax, selectors, fixtures, or test data mechanics. Route
those details to `test-standards`, `selectors`, `fixtures`, and `data-strategy`.

The strategy is risk-based: cover the highest business and technical risk at
the lowest reliable test layer.

---

## Test Pyramid

| Layer | Use For | Avoid |
|---|---|---|
| Unit (Vitest, `lib/**/*.test.ts`) | Calculations, Zod schemas, permission rules | Anything that needs the database |
| Integration (Vitest, `tests/integration/`) | `lib/*Service.ts` functions and queries on a test database | Visual or interaction behavior |
| Functional UI | One user-facing feature or page behavior | Full business journeys |
| E2E | Critical cross-feature journeys that prove system integration | Repeating every validation or UI edge case |
| Setup/auth | Preparing reusable state such as storage files | Assertions unrelated to setup validity |

The app uses Server Actions and has no REST API, so there are no API tests.
Default to unit and integration tests for business rules and validation because
they are faster and easier to cover deeply. Use UI tests for
behaviors users perceive. Use E2E sparingly for the few journeys that must work
as a complete product path.

---

## Scenario Placement

| Scenario | Preferred Location |
|---|---|
| Money math, schemas, permission matrix | `lib/<domain>/*.test.ts` |
| Service functions and database queries | `tests/integration/` |
| Form validation messages and interactive states | `e2e/tests/{area}/functional/` |
| Navigation, button behavior, visible feedback | `e2e/tests/{area}/functional/` |
| Full journey, such as quote → reserve → charge → close | `e2e/tests/{area}/e2e/` |
| Cross-role workflow | `e2e/tests/{area}/e2e/`, with the `asSupervisor` / `asPersonal` fixtures |

If a UI scenario needs many preconditions, create them through the page objects
with factory data, and test the underlying rule at the unit or integration layer.

---

## Suite Tags

| Tag | Strategic Meaning |
|---|---|
| `@smoke` | Minimal deploy gate for critical happy paths |
| `@sanity` | Fast confidence subset after focused changes |
| `@regression` | Broader feature coverage before release |
| `@e2e` | Complete user journey across features |
| `@destructive` | State-changing test that must include cleanup; always wins |

Each test has exactly one tag. `@functional` and `@api` are not used here.

---

## Coverage Planning

Before writing tests for a feature, produce a small plan:

```text
Feature: compras
Risk: a wrong total or stock movement corrupts the accounts.

Unit / integration coverage:
- purchase total from its lines; schema rejects negative costs
- saving a purchase writes the stock movements

Functional UI coverage:
- should ask for the account when "Ya está pagada" is checked without one

E2E coverage:
- should register a purchase and show the new stock

Out of scope:
- visual styling
```

For UI work, exploration with `playwright-cli` is required
before selectors or page objects are changed.

---

## Bug Severity

Use this when deciding whether a failure blocks release or should be filed for
later work.

| Severity | Meaning | Action |
|---|---|---|
| P0 | Security issue, data loss, app unavailable, critical path impossible | Stop and escalate immediately |
| P1 | Major feature broken with no acceptable workaround | Block release until fixed or explicitly waived |
| P2 | Important behavior broken with workaround or limited scope | File bug and include in release decision |
| P3 | Minor functional, copy, or usability issue | File bug; does not usually block release |
| P4 | Cosmetic/docs-only issue | Track as backlog |

Do not loosen a schema or drop a test to hide a bug; use `test.skip` with a
`// FIXME:` reason.

---

## Anti-Patterns

```text
Bad: test every validation rule through E2E only.
Bad: call a destructive mutation @smoke because it is important.
Bad: add a UI test for every rule a unit test already covers.
Bad: mark a failing critical journey as non-blocking without severity rationale.
```

---

## Related Skills

- `quality-gates` — release and merge readiness checks
- `test-standards` — spec-file structure after scenarios are chosen
- `playwright-cli` — mandatory UI exploration before UI implementation
- `debugging` — failure investigation and escalation
