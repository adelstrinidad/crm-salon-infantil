// Rebuilds the e2e database from scratch, right before the e2e dev server
// starts (playwright.config.ts → webServer). Every run gets a clean, migrated
// and seeded e2e.db, so the suite never writes to dev.db and nothing needs
// cleaning up afterwards.
//
// The admin and their approval code come from the SAME values the specs log in
// with (e2e/config/credentials.ts, fed by .env.e2e), hashed here — so the e2e
// database always matches the credentials, whatever dev.db's admin uses.
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { AdminCredentials, MANAGER_CODE } from "../e2e/config/credentials";
import { E2E_DATABASE_FILE } from "../e2e/config/database";

async function main() {
  const env = { ...process.env, DATABASE_URL: `file:./${E2E_DATABASE_FILE}` };

  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`${E2E_DATABASE_FILE}${suffix}`, { force: true });
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env, stdio: "inherit" });

  const { hashPassword } = await import("../lib/auth/password");
  execFileSync("npx", ["tsx", "prisma/seed.ts"], {
    env: {
      ...env,
      ADMIN_EMAIL: AdminCredentials.email,
      ADMIN_PASSWORD_HASH: await hashPassword(AdminCredentials.password),
    },
    stdio: "inherit",
  });

  // The admin's own approval code (what the specs type as MANAGER_CODE).
  process.env.DATABASE_URL = env.DATABASE_URL;
  const { prisma } = await import("../lib/prisma");
  await prisma.user.update({
    where: { email: AdminCredentials.email },
    data: { approvalCodeHash: await hashPassword(MANAGER_CODE) },
  });
  await prisma.$disconnect();
  console.log(`[e2e] ${E2E_DATABASE_FILE} listo`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
