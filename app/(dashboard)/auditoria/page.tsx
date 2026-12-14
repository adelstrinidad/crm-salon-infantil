import { History } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { listAuditFeed, AUDIT_FEED_SIZE } from "@/lib/audit/auditLog";

const NOT_RECORDED = "sin registro";

function fmtDateTime(d: Date): string {
  return d.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

// Who did it / who authorized. Rows from before the audit existed have no
// names: shown as "sin registro" rather than guessed.
function People({ actorName, approvedByName }: { actorName: string | null; approvedByName: string | null }) {
  return (
    <>
      <span className={actorName ? undefined : "text-muted-foreground italic"}>
        {actorName ?? NOT_RECORDED}
      </span>
      {approvedByName && (
        <span className="text-muted-foreground"> · autorizó {approvedByName}</span>
      )}
    </>
  );
}

// ADMIN-only feed of the sensitive operations: voids, reversals, removed event
// lines, approval-gated deletes/edits, cancellations and user changes.
export default async function AuditoriaPage() {
  const entries = await listAuditFeed();

  return (
    <div className="space-y-6">
      <PageHeader title="Auditoría" />
      <p className="text-sm text-muted-foreground">
        Las últimas {AUDIT_FEED_SIZE} operaciones sensibles, con quién las hizo y quién las autorizó.
        Las anteriores a este registro figuran como “{NOT_RECORDED}”.
      </p>

      {entries.length === 0 ? (
        <EmptyState
          icon={History}
          title="Todavía no hay operaciones registradas"
          description="Acá van a aparecer las anulaciones, cancelaciones, borrados y cambios de usuarios."
        />
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-muted-foreground uppercase text-xs">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Fecha</th>
                  <th className="px-4 py-3 text-left font-medium">Operación</th>
                  <th className="px-4 py-3 text-left font-medium">Sobre</th>
                  <th className="px-4 py-3 text-left font-medium">Detalle</th>
                  <th className="px-4 py-3 text-left font-medium">Quién</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {entries.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(e.at)}</td>
                    <td className="px-4 py-3 font-medium">{e.what}</td>
                    <td className="px-4 py-3">{e.target}</td>
                    <td className="px-4 py-3 text-muted-foreground">{e.detail ?? "—"}</td>
                    <td className="px-4 py-3">
                      <People actorName={e.actorName} approvedByName={e.approvedByName} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: cards */}
          <ul className="md:hidden space-y-3">
            {entries.map((e) => (
              <li key={e.id} className="rounded-xl border border-border bg-card p-4 shadow-sm text-sm space-y-1">
                <p className="text-xs text-muted-foreground">{fmtDateTime(e.at)}</p>
                <p className="font-medium">{e.what}</p>
                <p>{e.target}</p>
                {e.detail && <p className="text-muted-foreground">{e.detail}</p>}
                <p>
                  <People actorName={e.actorName} approvedByName={e.approvedByName} />
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
