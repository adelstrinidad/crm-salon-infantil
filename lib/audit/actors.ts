// Who took part in an audited operation. Snapshots (id + name at that moment):
// the audit tables keep no FK to User, so a record outlives the person.
export type AuditPerson = { id: string; name: string };

// `approver` is null for operations that need no approval code (e.g. removing a
// service line from an event).
export type AuditActors = { actor: AuditPerson; approver: AuditPerson | null };

export function actorColumns(actors: AuditActors) {
  return {
    actorUserId: actors.actor.id,
    actorName: actors.actor.name,
    approvedByUserId: actors.approver?.id ?? null,
    approvedByName: actors.approver?.name ?? null,
  };
}
