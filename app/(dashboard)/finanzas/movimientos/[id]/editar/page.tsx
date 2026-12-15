import { notFound } from "next/navigation";
import { getMovement, listAccounts } from "@/lib/finanzas/finanzasService";
import { MovementForm } from "@/components/finanzas/MovementForm";
import { updateMovementAction } from "../../../actions";
import type { MovementFormInput } from "@/lib/finanzas/schema";
import type { ApprovalInput } from "@/lib/auth/schema";
import { centsToPesos } from "@/lib/money";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { movementLock } from "@/lib/finanzas/movementLock";

type Props = { params: Promise<{ id: string }> };

function toDateInput(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default async function EditarMovimientoPage({ params }: Props) {
  const { id } = await params;
  const [movement, accounts] = await Promise.all([
    getMovement(id).catch(() => null),
    listAccounts(),
  ]);
  if (!movement) return notFound();

  // A movement written by a cobro or a pago is fixed by annulling it at its
  // origin; editing it here would leave that record out of sync.
  const lock = movementLock(movement);
  if (lock.locked) {
    return (
      <div className="space-y-4">
        <PageHeader title="Editar movimiento" />
        <Card className="p-5 max-w-xl space-y-3">
          <p className="font-medium">{lock.reason}: este movimiento no se edita.</p>
          <p className="text-sm text-muted-foreground">
            Lo generó un cobro o un pago. Si está mal, anulalo desde donde se registró: el
            detalle del evento (Movimientos → Ver detalle) o la pantalla de pagos.
          </p>
          <div className="flex gap-2">
            {movement.event && (
              <Link href={`/eventos/${movement.event.id}`} className={cn(buttonVariants())}>
                Ir al evento
              </Link>
            )}
            <Link href="/finanzas/movimientos" className={cn(buttonVariants({ variant: "outline" }))}>
              Volver
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const defaultValues: Partial<MovementFormInput> = {
    type: movement.type as MovementFormInput["type"],
    amount: String(centsToPesos(movement.amount)),
    accountId: movement.accountId,
    toAccountId: movement.toAccountId ?? undefined,
    date: toDateInput(new Date(movement.date)),
    description: movement.description ?? "",
  };

  async function handleSubmit(data: MovementFormInput, approval: ApprovalInput) {
    "use server";
    return updateMovementAction(id, data, approval);
  }

  return (
    <div>
      <PageHeader title="Editar movimiento" />
      <MovementForm
        onSubmit={handleSubmit}
        accounts={accounts}
        defaultValues={defaultValues}
        submitLabel="Guardar cambios"
        cancelHref="/finanzas/movimientos"
        requiresApproval
      />
    </div>
  );
}
