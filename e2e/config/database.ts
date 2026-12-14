// The e2e suite's own SQLite database and server, separate from dev.db and
// the dev server on :3000. Rebuilt on every run by scripts/e2e-prepare-db.ts.
export const E2E_DATABASE_FILE = "e2e.db";
export const E2E_PORT = 3100;
export const E2E_DIST_DIR = ".next-e2e";
