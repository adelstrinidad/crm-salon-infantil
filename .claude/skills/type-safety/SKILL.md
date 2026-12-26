---
name: type-safety
description: >
  Typing rules for the Playwright suite under e2e/: no `any`, typed factories and
  page-object form data, and where the app's Zod schemas live. Use when typing
  test code or fixing any-type violations there.
---

# Type Safety Skill

## Context

TypeScript strict mode is on and `any` is not allowed. The app has no REST API,
so the suite has no response schemas: don't create `fixtures/api/schemas`.

---

## Rules

- A form page object exports the type of the data it fills, such as
  `ClienteFormData` in `e2e/pages/clientes/cliente-form.page.ts`.
- A factory takes `Partial<ThatType>` as overrides and returns `ThatType`. Import
  it with `import type`.
- Locator getters return `Locator`; action methods declare their return type.
- Static data uses `as const`, so its values keep their literal types.
- Use `unknown` plus a check when a type really isn't known.

---

## The App's Zod Schemas

Form schemas live in `lib/<domain>/schema.ts`, with the type derived from the
schema (`z.infer<typeof clientFormSchema>`). Test them with Vitest in
`lib/<domain>/schema.test.ts`, not through Playwright. The repo uses Zod 4: `zod`
and `zod/v4` both resolve to it, so match the file you are editing.

---

## Anti-Patterns

```typescript
// Bad: any
const data: any = generateClient();

// Bad: redeclaring a type that the page object already exports
type Client = { name: string; phone?: string };

// Bad: hand-written type next to a Zod schema
type ClientInput = { name: string };  // use z.infer<typeof clientFormSchema>
```

---

## Related Skills
- `data-strategy` — factories and static data
- `page-objects` — where form data types are declared
