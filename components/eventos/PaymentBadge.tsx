import type { EventPaymentStatus } from "@/lib/events/paymentStatus";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

// Collection badge shown next to the state of a running/closed event (whose
// state no longer says whether it was paid): "Pagado" or "Saldo $X". Renders
// nothing for a null status (state already tells it, no price, or no access).
export function PaymentBadge({ status, className }: { status: EventPaymentStatus | null; className?: string }) {
  if (!status) return null;
  const paid = status.kind === "pagado";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        paid
          ? "bg-success/10 text-success border-success/20"
          : "bg-amber-100/70 text-amber-900 border-amber-200",
        className,
      )}
    >
      {paid ? "Pagado" : `Saldo ${formatMoney(status.saldo)}`}
    </span>
  );
}
