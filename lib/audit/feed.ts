// Pure mapping of the four audit sources into one feed for /auditoria. No
// Prisma import — the rows come in as plain objects — so it is unit-testable.
import { removalReasonLabel } from "@/lib/consumos/removalReasons";
import { reversalReasonLabel } from "@/lib/pagos/reversalReasons";

export type AuditEntry = {
  id: string; // unique across sources (prefixed)
  at: Date;
  what: string; // Spanish label of the operation
  target: string; // what it was done to
  detail: string | null;
  actorName: string | null; // null = not recorded (rows from before F5)
  approvedByName: string | null; // null = no approval needed, or not recorded
};

// Labels for AuditLog.action keys. Kept next to the feed so a new key shows up
// as its raw value (still readable) until it gets a label here.
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "evento.cancelar": "Canceló un evento",
  "evento.eliminar": "Eliminó un evento",
  "catalogo.eliminar": "Eliminó del catálogo",
  "cliente.eliminar": "Eliminó un cliente",
  "movimiento.editar": "Editó un movimiento",
  "movimiento.eliminar": "Eliminó un movimiento",
  "usuario.crear": "Creó un usuario",
  "usuario.editar": "Cambió un usuario",
  "usuario.password": "Cambió la contraseña de un usuario",
};

// ReversedPayment kinds that undo money the venue received, not money it paid.
const COBRO_REVERSAL_KINDS = new Set(["cobro", "consumo"]);

const LINE_KIND_LABELS: Record<string, string> = {
  provider: "prestador",
  service: "servicio",
  staff: "personal",
};

type LogRow = {
  id: string;
  at: Date;
  action: string;
  entityLabel: string;
  detail: string | null;
  actorName: string;
  approvedByName: string | null;
};
type ConsumoRow = {
  id: string;
  removedAt: Date;
  eventName: string;
  insumoName: string;
  qty: number;
  tableNumber: number;
  reason: string;
  reasonText: string | null;
  actorName: string | null;
  approvedByName: string | null;
};
type LineRow = {
  id: string;
  removedAt: Date;
  kind: string;
  eventName: string;
  entityName: string;
  actorName: string | null;
};
type ReversalRow = {
  id: string;
  kind: string;
  reversedAt: Date;
  eventName: string | null;
  entityName: string;
  reason: string;
  reasonText: string | null;
  actorName: string | null;
  approvedByName: string | null;
};

function withText(label: string, text: string | null): string {
  return text ? `${label}: ${text}` : label;
}

export function mergeAuditFeed(
  sources: { logs: LogRow[]; consumos: ConsumoRow[]; lines: LineRow[]; reversals: ReversalRow[] },
  limit: number
): AuditEntry[] {
  const entries: AuditEntry[] = [
    ...sources.logs.map((r) => ({
      id: `log-${r.id}`,
      at: r.at,
      what: AUDIT_ACTION_LABELS[r.action] ?? r.action,
      target: r.entityLabel,
      detail: r.detail,
      actorName: r.actorName,
      approvedByName: r.approvedByName,
    })),
    ...sources.consumos.map((r) => ({
      id: `consumo-${r.id}`,
      at: r.removedAt,
      what: "Anuló un consumo",
      target: `${r.eventName} — ${r.qty} × ${r.insumoName} (mesa ${r.tableNumber})`,
      detail: withText(removalReasonLabel(r.reason), r.reasonText),
      actorName: r.actorName,
      approvedByName: r.approvedByName,
    })),
    ...sources.lines.map((r) => ({
      id: `linea-${r.id}`,
      at: r.removedAt,
      what: `Quitó un ${LINE_KIND_LABELS[r.kind] ?? r.kind} de un evento`,
      target: `${r.eventName} — ${r.entityName}`,
      detail: null,
      actorName: r.actorName,
      approvedByName: null,
    })),
    ...sources.reversals.map((r) => ({
      id: `pago-${r.id}`,
      at: r.reversedAt,
      what: COBRO_REVERSAL_KINDS.has(r.kind) ? "Anuló un cobro" : "Anuló un pago",
      target: r.eventName ? `${r.eventName} — ${r.entityName}` : r.entityName,
      detail: withText(reversalReasonLabel(r.reason), r.reasonText),
      actorName: r.actorName,
      approvedByName: r.approvedByName,
    })),
  ];
  return entries.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}
