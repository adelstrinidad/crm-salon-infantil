import { listEventsInRange, getCobradoByEvent } from "@/lib/events/eventService";
import { paymentBadgeFor } from "@/lib/events/paymentStatus";
import { needsHoursRegistration } from "@/lib/events/hoursPending";
import { formatMoney } from "@/lib/money";
import { fetchArgentineHolidaysForYears } from "@/lib/calendar/holidays";
import { CalendarClient } from "@/components/calendario/CalendarClient";
import { requireSession } from "@/lib/auth/session";
import { canRole } from "@/lib/auth/permissions";

type Props = { searchParams: Promise<{ year?: string }> };

export default async function CalendarioPage({ searchParams }: Props) {
  const sp = await searchParams;
  const user = await requireSession();
  const now = new Date();
  const year = sp.year ? parseInt(sp.year) : now.getFullYear();

  // Load full year ± 1 month buffer so client-side navigation feels instant
  const start = new Date(year - 1, 11, 1);
  const end = new Date(year + 1, 0, 31, 23, 59, 59);
  // Holidays span the same year buffer; the fetch degrades to [] on failure.
  const [events, holidays] = await Promise.all([
    listEventsInRange(start, end),
    fetchArgentineHolidaysForYears([year - 1, year, year + 1]),
  ]);
  // Running/closed events that still owe get a "Saldo $X" marker on their chip
  // (their state no longer says it). Money → only for roles that see prices.
  const seesPrices = canRole(user.role, "ver.precios");
  const cobrado = seesPrices
    ? await getCobradoByEvent(
        events.filter((e) => paymentBadgeFor(e.state, e.totalPrice, 0) != null).map((e) => e.id),
      )
    : new Map<string, number>();
  const saldoLabel = (e: (typeof events)[number]) => {
    if (!seesPrices) return undefined;
    const badge = paymentBadgeFor(e.state, e.totalPrice, cobrado.get(e.id) ?? 0);
    return badge?.kind === "saldo" ? `Saldo ${formatMoney(badge.saldo)}` : undefined;
  };

  return (
    <CalendarClient
      events={events.map((e) => ({
        id: e.id,
        title: e.name,
        startMs: new Date(e.startAt).getTime(),
        endMs: new Date(e.endAt).getTime(),
        state: e.state,
        eventType: e.eventType,
        saldoLabel: saldoLabel(e),
        hoursPending: needsHoursRegistration(e, now),
      }))}
      holidays={holidays}
      defaultDateMs={new Date(year, now.getMonth(), now.getDate()).getTime()}
      canCreate={canRole(user.role, "evento.crear")}
      canReschedule={canRole(user.role, "evento.reprogramar")}
      canOpenEvents={canRole(user.role, "calendario.abrirEvento")}
    />
  );
}
