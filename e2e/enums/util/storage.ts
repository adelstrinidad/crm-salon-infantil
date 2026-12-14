// Storage-state file paths (auth sessions). Written by e2e/tests/auth.setup.ts,
// consumed by the "e2e" Playwright project (ADMIN, the default session) and by
// the role-session fixtures (SUPERVISOR, PERSONAL). .auth/ is gitignored.
export enum StorageStatePaths {
  ADMIN = ".auth/admin.json",
  SUPERVISOR = ".auth/supervisor.json",
  PERSONAL = ".auth/personal.json",
}
