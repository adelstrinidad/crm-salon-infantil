"use server";

import { revalidatePath } from "next/cache";
import {
  reverseProviderPayment,
  reverseServicePayment,
  reverseStaffPayment,
  type ReversalInput,
} from "@/lib/pagos/pagosService";
import { reverseCompraPayment } from "@/lib/compras/compraService";
import { reversalSchema } from "@/lib/pagos/schema";
import { verifyApprovalCode, type Approver } from "@/lib/auth/approval";
import { requirePermission } from "@/lib/auth/session";

// Reverse a settled payment ("Anular pago") for any of the four payable kinds.
// Sensitive (moves money), so it needs an approver's own approval code (any
// active ADMIN/SUPERVISOR) — verified here at the boundary, like the consumos
// void. The amount is read server-side from the original movement; the client
// only supplies which line, who approves + their code, and a reason. The
// approver is returned so the audit phase can persist who authorized.
export async function anularPagoAction(input: {
  kind: string;
  id: string;
  approverId: string;
  code: string;
  reason: string;
  reasonText?: string;
}): Promise<{ ok: true; approver: Approver } | { ok: false; error: string }> {
  const user = await requirePermission("pago.anular");

  const parsed = reversalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const { kind, id, approverId, code, reason, reasonText } = parsed.data;

  const approval = await verifyApprovalCode(approverId, code);
  if (!approval.ok) return { ok: false, error: approval.error };
  const { approver } = approval;

  const reversal: ReversalInput = { reason, reasonText };
  const actors = { actor: user, approver };

  if (kind === "compra") {
    const result = await reverseCompraPayment(id, reversal, actors);
    if (!result.ok) return result;
    revalidatePath("/pagos/proveedores");
    revalidatePath("/compras");
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/movimientos");
    return { ok: true, approver };
  }

  const result =
    kind === "service"
      ? await reverseServicePayment(id, reversal, actors)
      : kind === "staff"
        ? await reverseStaffPayment(id, reversal, actors)
        : await reverseProviderPayment(id, reversal, actors);
  if (!result.ok) return result;

  revalidatePath(kind === "staff" ? "/pagos/personal" : "/pagos/prestadores");
  if (result.eventId) {
    revalidatePath(`/eventos/${result.eventId}`);
    revalidatePath(`/eventos/${result.eventId}/editar`);
  }
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true, approver };
}
