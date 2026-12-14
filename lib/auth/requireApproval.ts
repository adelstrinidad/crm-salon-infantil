import { requirePermission, type CurrentUser } from "./session";
import { needsApproval, type PermissionKey } from "./permissions";
import { verifyApprovalCode, type Approver } from "./approval";
import { approvalInputSchema } from "./schema";

export type ApprovedPermission =
  | { ok: true; user: CurrentUser; approver: Approver }
  | { ok: false; error: string };

// The guard for every action marked `approval: true` in PERMISSIONS: the
// caller's role must allow `key` (404 otherwise, like requirePermission) AND
// an active ADMIN/SUPERVISOR must authorize with their own code. A wrong code
// is an expected outcome, returned as an error the dialog can show. Returns
// both people so the action can record who did it and who approved.
export async function requireApprovedPermission(
  key: PermissionKey,
  approval: unknown
): Promise<ApprovedPermission> {
  if (!needsApproval(key)) {
    // A programming error, not a user one: the matrix says this action runs
    // without approval, so asking for a code here would be a silent mismatch.
    throw new Error(`Permission "${key}" is not approval-gated`);
  }
  const user = await requirePermission(key);

  const parsed = approvalInputSchema.safeParse(approval);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const verified = await verifyApprovalCode(parsed.data.approverId, parsed.data.code);
  if (!verified.ok) return { ok: false, error: verified.error };
  return { ok: true, user, approver: verified.approver };
}
