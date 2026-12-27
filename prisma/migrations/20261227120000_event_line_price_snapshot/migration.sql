-- Event lines keep their own copy of the catalog cost, price and hourly rate.
-- The new columns are required and have no backfill: a database that already has
-- event lines must be rebuilt (prisma migrate reset + db:seed). On such a
-- database this migration fails instead of inventing prices.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_EventBonificado" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "price" INTEGER NOT NULL,
    CONSTRAINT "EventBonificado_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventBonificado_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_EventBonificado" ("eventId", "id", "qty", "serviceId") SELECT "eventId", "id", "qty", "serviceId" FROM "EventBonificado";
DROP TABLE "EventBonificado";
ALTER TABLE "new_EventBonificado" RENAME TO "EventBonificado";
CREATE INDEX "EventBonificado_serviceId_idx" ON "EventBonificado"("serviceId");
CREATE UNIQUE INDEX "EventBonificado_eventId_serviceId_key" ON "EventBonificado"("eventId", "serviceId");
CREATE TABLE "new_EventService" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "cost" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" DATETIME,
    "paidMovementId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventService_paidMovementId_fkey" FOREIGN KEY ("paidMovementId") REFERENCES "Movement" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EventService_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventService_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_EventService" ("createdAt", "eventId", "id", "paid", "paidAt", "paidMovementId", "qty", "serviceId") SELECT "createdAt", "eventId", "id", "paid", "paidAt", "paidMovementId", "qty", "serviceId" FROM "EventService";
DROP TABLE "EventService";
ALTER TABLE "new_EventService" RENAME TO "EventService";
CREATE UNIQUE INDEX "EventService_paidMovementId_key" ON "EventService"("paidMovementId");
CREATE INDEX "EventService_serviceId_idx" ON "EventService"("serviceId");
CREATE UNIQUE INDEX "EventService_eventId_serviceId_key" ON "EventService"("eventId", "serviceId");
CREATE TABLE "new_EventStaff" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "hourlyRate" INTEGER NOT NULL,
    "estMinutes" INTEGER,
    "actualMinutes" INTEGER,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" DATETIME,
    "paidMovementId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventStaff_paidMovementId_fkey" FOREIGN KEY ("paidMovementId") REFERENCES "Movement" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EventStaff_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventStaff_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_EventStaff" ("actualMinutes", "createdAt", "estMinutes", "eventId", "id", "paid", "paidAt", "paidMovementId", "staffId") SELECT "actualMinutes", "createdAt", "estMinutes", "eventId", "id", "paid", "paidAt", "paidMovementId", "staffId" FROM "EventStaff";
DROP TABLE "EventStaff";
ALTER TABLE "new_EventStaff" RENAME TO "EventStaff";
CREATE UNIQUE INDEX "EventStaff_paidMovementId_key" ON "EventStaff"("paidMovementId");
CREATE INDEX "EventStaff_staffId_idx" ON "EventStaff"("staffId");
CREATE UNIQUE INDEX "EventStaff_eventId_staffId_key" ON "EventStaff"("eventId", "staffId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
