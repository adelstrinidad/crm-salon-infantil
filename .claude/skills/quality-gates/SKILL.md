---
name: quality-gates
description: >
  Defines merge and release quality gates for this Playwright scaffold. Use
  when deciding whether a change is done, reviewing PR readiness, setting CI
  checks, auditing skipped tests, or determining whether failures block release.
---

# Quality Gates Skill

## Context

This skill answers "is this change ready to merge or release?" It does not own
how to write the tests. Route implementation details to `test-standards`,
`page-objects`, `data-strategy`, and `type-safety`.

Quality gates are intentionally boring: green checks, no hidden coverage gaps,
and failures classified with clear severity.

---

## Required Gates

| Gate | Requirement | Blocks? |
|---|---|---|
| TypeScript | `npx tsc --noEmit` passes | Yes |
| Lint | `npm run lint` passes without warnings | Yes |
| Unit + integration | `npm test` passes with clean output | Yes |
| Affected tests | Modified or related specs pass | Yes |
| Smoke | Critical `@smoke` suite passes before release | Yes |
| Skips | No `test.skip` without `// FIXME:` and reason | Yes |
| Secrets | No credentials, tokens, or route paths hardcoded | Yes |
| Test data | Factories/static TS data follow `data-strategy` | Yes |
| P0/P1 bugs | No open unwaived P0/P1 bugs | Yes |

Use the smallest meaningful check set while working, then the full set before
pushing. The pre-push hook runs `npm test`; the other checks are run by hand.

---

## Local Done Checklist

For a normal code or test change:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run test:e2e -- e2e/tests/{area}/path/to/affected.spec.ts
```

If a command cannot run locally, report the reason and the remaining risk.

---

## Release Gate Checklist

Before release:

- `@smoke` is green.
- `npm test` is green.
- No P0 bugs are open.
- P1 bugs are fixed or explicitly waived by the team.
- All `test.skip` calls include `// FIXME:` with a bug link or clear reason.
- All destructive tests include cleanup hooks.

---

## Failure Policy

| Failure | Action |
|---|---|
| P0 | Stop release and escalate immediately |
| P1 | Block release unless explicitly waived |
| P2 | Include in release risk decision |
| P3/P4 | Track without blocking unless volume indicates systemic quality risk |
| Flake | Load `debugging`, prove with repeat runs, fix root cause |

---

## Anti-Patterns

```text
Bad: merging because only one test is failing.
Bad: raising timeouts to pass a gate.
Bad: deleting assertions to make the suite green.
Bad: accepting a skipped test without a FIXME reason.
```

---

## Related Skills

- `test-strategy` — deciding which coverage is required
- `debugging` — what to do when a gate is red
- `common-tasks` — implementation checklist for generated artifacts
