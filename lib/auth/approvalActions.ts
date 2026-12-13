"use server";

import { requireSession } from "./session";
import { approvalContextSchema, type ApprovalContext } from "./schema";
import { getApprovalOptions, type ApprovalOptions } from "./approval";

// Feeds the approval dialog (ApprovalFields): who can authorize, and who is
// preselected. Loaded when the dialog opens rather than threaded through every
// page that hosts an "Anular" button — the list must be fresh at that moment
// anyway (someone may have just set their code).
export async function getApprovalOptionsAction(context: ApprovalContext): Promise<ApprovalOptions> {
  const user = await requireSession();
  const parsed = approvalContextSchema.safeParse(context);
  if (!parsed.success) return { approvers: [], defaultApproverId: "" };
  return getApprovalOptions(user.id, parsed.data);
}
