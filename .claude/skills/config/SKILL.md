---
name: config
description: >
  Teaches how to manage Playwright configuration, environment variables, and
  project setup. Use when modifying playwright.config.ts, adding environment
  variables, configuring workers, or setting up project dependencies.
---

# Config Skill

## Context

Configuration changes affect every test. Prefer the existing project patterns
in `playwright.config.ts` and `e2e/config/**`. Always verify broadly
after config changes, and never change worker count without a clear reason.

---

## Key Configuration Areas

Read `playwright.config.ts` for current values. What to preserve:

- `workers: 1` and `fullyParallel: false`: specs in a run share one database.
- The suite starts its own server on :3100 against `e2e.db`, rebuilt every run by
  `scripts/e2e-prepare-db.ts`; `dev.db` and :3000 are never touched.
- Retries are 1 on CI and 0 locally, so flakiness stays visible.

Suite credentials come from `.env.e2e` (gitignored; template in `.env.e2e.example`)
through `e2e/config/credentials.ts`.

---

## Anti-Patterns

```typescript
// ❌ Hardcoded URL in config
baseURL: 'https://staging.myapp.com',    // derive it from E2E_PORT, as today

// ❌ Retries on locally — hides flakiness
retries: 2,   // should be 0 locally

// ❌ trace: 'on' always — massive disk usage
trace: 'on',  // use 'on-first-retry'
```

---

## Related Skills
- `fixtures` — worker scoping to reduce parallel resource conflicts
- `debugging` — CI vs local configuration differences
