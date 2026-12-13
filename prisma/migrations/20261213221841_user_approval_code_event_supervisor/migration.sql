-- RBAC phase F3: one approval code per supervisor + the event's supervisor.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "approvalCodeHash" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientId" TEXT,
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PRESUPUESTADO',
    "details" TEXT,
    "notes" TEXT,
    "totalPrice" INTEGER NOT NULL DEFAULT 0,
    "consumosStartedAt" DATETIME,
    "consumosClosedAt" DATETIME,
    "supervisorId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Event_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Event_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Event" ("clientId", "clientName", "consumosClosedAt", "consumosStartedAt", "createdAt", "details", "endAt", "eventType", "id", "name", "notes", "startAt", "state", "totalPrice", "updatedAt") SELECT "clientId", "clientName", "consumosClosedAt", "consumosStartedAt", "createdAt", "details", "endAt", "eventType", "id", "name", "notes", "startAt", "state", "totalPrice", "updatedAt" FROM "Event";
DROP TABLE "Event";
ALTER TABLE "new_Event" RENAME TO "Event";
CREATE INDEX "Event_startAt_idx" ON "Event"("startAt");
CREATE INDEX "Event_state_idx" ON "Event"("state");
CREATE INDEX "Event_clientId_idx" ON "Event"("clientId");
CREATE INDEX "Event_supervisorId_idx" ON "Event"("supervisorId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Data move (hand-written): the shared manager code becomes the personal
-- approval code of the owner — the oldest ADMIN, preferring an active one — so
-- nobody is left unable to authorize on deploy day. The AppSetting row is only
-- dropped once the code has landed on a user; on a database with no ADMIN the
-- row stays (harmless) and MANAGER_CODE_HASH still bootstraps at runtime.
UPDATE "User"
SET "approvalCodeHash" = (SELECT "value" FROM "AppSetting" WHERE "key" = 'managerCodeHash')
WHERE "id" = (
    SELECT "id" FROM "User" WHERE "role" = 'ADMIN' ORDER BY "active" DESC, "createdAt" ASC LIMIT 1
)
  AND EXISTS (SELECT 1 FROM "AppSetting" WHERE "key" = 'managerCodeHash');

DELETE FROM "AppSetting"
WHERE "key" = 'managerCodeHash'
  AND EXISTS (SELECT 1 FROM "User" WHERE "approvalCodeHash" IS NOT NULL);
