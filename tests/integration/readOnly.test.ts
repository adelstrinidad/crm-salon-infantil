import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma, resetDb, makeEvent, makeProvider, makeUser } from "./setup/db";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import { listEventsFiltered } from "@/lib/events/eventService";
import { dayBounds } from "@/lib/events/today";

// Read-only views per role: the floor staff's "today" list, and the owner's
// grip on event costs.
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { addProviderAction } = await import("@/app/(dashboard)/eventos/[id]/providers-actions");

beforeEach(async () => {
  await resetDb();
  cookieToken = undefined;
});

describe("listEventsFiltered — activeDuring (PERSONAL sees today's events)", () => {
  // Mid-day reference so local/UTC offsets never move it to another day.
  const today = dayBounds(new Date(2026, 11, 14, 12, 0));
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0);

  it("lists events overlapping the day, including one that started last night", async () => {
    const hoy = await makeEvent({ name: "Hoy", startAt: at(14, 15), endAt: at(14, 19) });
    const nocturno = await makeEvent({ name: "Nocturno", startAt: at(13, 22), endAt: at(14, 2) });
    await makeEvent({ name: "Ayer", startAt: at(13, 15), endAt: at(13, 19) });
    await makeEvent({ name: "Mañana", startAt: at(15, 15), endAt: at(15, 19) });

    const { rows, total } = await listEventsFiltered({ activeDuring: today, skip: 0, take: 50 });

    expect(total).toBe(2);
    expect(rows.map((r) => r.id).sort()).toEqual([hoy.id, nocturno.id].sort());
  });

  it("ignores from/to when activeDuring is set", async () => {
    await makeEvent({ startAt: at(1, 15), endAt: at(1, 19) });
    const { total } = await listEventsFiltered({
      activeDuring: today,
      from: new Date(2026, 0, 1),
      to: new Date(2026, 11, 31),
      skip: 0,
      take: 50,
    });
    expect(total).toBe(0);
  });
});

describe("addProviderAction — the per-event cost is the owner's", () => {
  async function logInAs(role: "ADMIN" | "SUPERVISOR") {
    const user = await makeUser({ role });
    cookieToken = await signToken({ sub: user.id, role }, freshAbsoluteDeadline());
  }

  it("a SUPERVISOR adds the provider at its catalog cost, whatever cost is sent", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    await logInAs("SUPERVISOR");

    expect(await addProviderAction(event.id, provider.id, 1)).toEqual({ ok: true });

    const line = await prisma.eventProvider.findFirstOrThrow({ where: { eventId: event.id } });
    expect(line.cost).toBe(50000);
  });

  it("the ADMIN can set a per-event cost", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    await logInAs("ADMIN");

    await addProviderAction(event.id, provider.id, 72000);

    const line = await prisma.eventProvider.findFirstOrThrow({ where: { eventId: event.id } });
    expect(line.cost).toBe(72000);
  });
});
