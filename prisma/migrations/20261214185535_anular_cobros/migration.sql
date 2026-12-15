-- AlterTable
ALTER TABLE "Movement" ADD COLUMN "reversedAt" DATETIME;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_EventConsumo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "insumoId" TEXT NOT NULL,
    "tableNumber" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "payerType" TEXT NOT NULL DEFAULT 'CLIENTE',
    "payerLabel" TEXT,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" DATETIME,
    "paidMovementId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventConsumo_paidMovementId_fkey" FOREIGN KEY ("paidMovementId") REFERENCES "Movement" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EventConsumo_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventConsumo_insumoId_fkey" FOREIGN KEY ("insumoId") REFERENCES "Insumo" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_EventConsumo" ("createdAt", "eventId", "id", "insumoId", "paid", "paidAt", "payerLabel", "payerType", "qty", "tableNumber", "unitPrice") SELECT "createdAt", "eventId", "id", "insumoId", "paid", "paidAt", "payerLabel", "payerType", "qty", "tableNumber", "unitPrice" FROM "EventConsumo";
DROP TABLE "EventConsumo";
ALTER TABLE "new_EventConsumo" RENAME TO "EventConsumo";
CREATE INDEX "EventConsumo_eventId_idx" ON "EventConsumo"("eventId");
CREATE INDEX "EventConsumo_insumoId_idx" ON "EventConsumo"("insumoId");
CREATE INDEX "EventConsumo_payerType_idx" ON "EventConsumo"("payerType");
CREATE INDEX "EventConsumo_paidMovementId_idx" ON "EventConsumo"("paidMovementId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill: payments annulled before this column existed are already recorded
-- in ReversedPayment; mark their original movement as reversed.
UPDATE "Movement" SET "reversedAt" = (
    SELECT rp."reversedAt" FROM "ReversedPayment" rp WHERE rp."originalMovementId" = "Movement"."id"
)
WHERE "id" IN (SELECT "originalMovementId" FROM "ReversedPayment");

-- Backfill: link paid consumo lines to the payment that settled them, when the
-- event has exactly one consumo payment (unambiguous). Older lines on events
-- with several payments stay unlinked; their payment can't be annulled.
UPDATE "EventConsumo" SET "paidMovementId" = (
    SELECT m."id" FROM "Movement" m
    WHERE m."eventId" = "EventConsumo"."eventId" AND m."kind" = 'consumo' AND m."type" = 'INGRESO'
)
WHERE "paid" = true
  AND (
    SELECT COUNT(*) FROM "Movement" m
    WHERE m."eventId" = "EventConsumo"."eventId" AND m."kind" = 'consumo' AND m."type" = 'INGRESO'
  ) = 1;
