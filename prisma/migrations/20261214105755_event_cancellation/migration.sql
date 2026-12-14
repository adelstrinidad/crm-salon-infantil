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
    "cancelReason" TEXT,
    "cancelledAt" DATETIME,
    "cancelledById" TEXT,
    "cancelApprovedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Event_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Event_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Event_cancelApprovedById_fkey" FOREIGN KEY ("cancelApprovedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Event_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Event" ("clientId", "clientName", "consumosClosedAt", "consumosStartedAt", "createdAt", "details", "endAt", "eventType", "id", "name", "notes", "startAt", "state", "supervisorId", "totalPrice", "updatedAt") SELECT "clientId", "clientName", "consumosClosedAt", "consumosStartedAt", "createdAt", "details", "endAt", "eventType", "id", "name", "notes", "startAt", "state", "supervisorId", "totalPrice", "updatedAt" FROM "Event";
DROP TABLE "Event";
ALTER TABLE "new_Event" RENAME TO "Event";
CREATE INDEX "Event_startAt_idx" ON "Event"("startAt");
CREATE INDEX "Event_state_idx" ON "Event"("state");
CREATE INDEX "Event_clientId_idx" ON "Event"("clientId");
CREATE INDEX "Event_supervisorId_idx" ON "Event"("supervisorId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
