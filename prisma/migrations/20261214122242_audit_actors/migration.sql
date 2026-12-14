-- AlterTable
ALTER TABLE "RemovedConsumo" ADD COLUMN "actorName" TEXT;
ALTER TABLE "RemovedConsumo" ADD COLUMN "actorUserId" TEXT;
ALTER TABLE "RemovedConsumo" ADD COLUMN "approvedByName" TEXT;
ALTER TABLE "RemovedConsumo" ADD COLUMN "approvedByUserId" TEXT;

-- AlterTable
ALTER TABLE "RemovedEventLine" ADD COLUMN "actorName" TEXT;
ALTER TABLE "RemovedEventLine" ADD COLUMN "actorUserId" TEXT;

-- AlterTable
ALTER TABLE "ReversedPayment" ADD COLUMN "actorName" TEXT;
ALTER TABLE "ReversedPayment" ADD COLUMN "actorUserId" TEXT;
ALTER TABLE "ReversedPayment" ADD COLUMN "approvedByName" TEXT;
ALTER TABLE "ReversedPayment" ADD COLUMN "approvedByUserId" TEXT;

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityLabel" TEXT NOT NULL,
    "detail" TEXT,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "approvedByName" TEXT
);

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");
