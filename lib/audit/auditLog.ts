// The general audit log (AuditLog) and the unified feed behind /auditoria.
import { prisma } from "@/lib/prisma";
import { actorColumns, type AuditActors } from "./actors";
import { mergeAuditFeed, type AuditEntry } from "./feed";

export type AuditRecord = {
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  detail?: string | null;
  actors: AuditActors;
};

// Written right after the operation succeeds, by the action that ran it. If
// this insert failed the operation would stand unlogged — acceptable for a
// small venue's log, and far simpler than threading a transaction through
// every service.
export async function recordAudit(record: AuditRecord): Promise<void> {
  const { actorUserId, actorName, approvedByUserId, approvedByName } = actorColumns(record.actors);
  await prisma.auditLog.create({
    data: {
      action: record.action,
      entityType: record.entityType,
      entityId: record.entityId,
      entityLabel: record.entityLabel,
      detail: record.detail ?? null,
      actorUserId,
      actorName,
      approvedByUserId,
      approvedByName,
    },
  });
}

export const AUDIT_FEED_SIZE = 200;

// The latest entries across the four audit sources, newest first. Each source
// is capped at the feed size, so the merged top-N is exact.
export async function listAuditFeed(limit = AUDIT_FEED_SIZE): Promise<AuditEntry[]> {
  const [logs, consumos, lines, reversals] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { at: "desc" }, take: limit }),
    prisma.removedConsumo.findMany({ orderBy: { removedAt: "desc" }, take: limit }),
    prisma.removedEventLine.findMany({ orderBy: { removedAt: "desc" }, take: limit }),
    prisma.reversedPayment.findMany({ orderBy: { reversedAt: "desc" }, take: limit }),
  ]);
  return mergeAuditFeed({ logs, consumos, lines, reversals }, limit);
}
