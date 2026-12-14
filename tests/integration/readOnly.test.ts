import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma, resetDb, makeEvent, makeProvider, makeUser } from "./setup/db";
import { signToken, freshAbsoluteDeadline } from "@/lib/auth/jwt";
import { listEventsFiltered } from "@/lib/events/eventService";

// Read-only views per role: which events each role lists, and the owner's
// grip on event lines and costs.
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

describe("listEventsFiltered — scope (what each role may list)", () => {
  // Mid-day reference so local/UTC offsets never move it to another day.
  const now = new Date(2026, 11, 14, 12, 0);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0);
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

  it("today: events overlapping the day, including one that started last night", async () => {
    const hoy = await makeEvent({ name: "Hoy", startAt: at(14, 15), endAt: at(14, 19) });
    const nocturno = await makeEvent({ name: "Nocturno", startAt: at(13, 22), endAt: at(14, 2) });
    await makeEvent({ name: "Ayer", startAt: at(13, 15), endAt: at(13, 19) });
    await makeEvent({ name: "Mañana", startAt: at(15, 15), endAt: at(15, 19) });

    const { rows, total } = await listEventsFiltered({ scope: "today", now, skip: 0, take: 50 });

    expect(total).toBe(2);
    expect(ids(rows)).toEqual([hoy.id, nocturno.id].sort());
  });

  it("today: also lists a running event on another day", async () => {
    const enCurso = await makeEvent({ state: "EN_CURSO", startAt: at(20, 15), endAt: at(20, 19) });
    await makeEvent({ state: "PAGADO", startAt: at(20, 10), endAt: at(20, 12) });

    const { rows } = await listEventsFiltered({ scope: "today", now, skip: 0, take: 50 });

    expect(ids(rows)).toEqual([enCurso.id]);
  });

  it("today: a search still narrows the list", async () => {
    await makeEvent({ name: "Cumple Lola", startAt: at(14, 15), endAt: at(14, 19) });
    const otro = await makeEvent({ name: "Bautismo", startAt: at(14, 8), endAt: at(14, 10) });

    const { rows } = await listEventsFiltered({ scope: "today", now, q: "Bautismo", skip: 0, take: 50 });

    expect(ids(rows)).toEqual([otro.id]);
  });

  it("today: ignores from/to", async () => {
    await makeEvent({ startAt: at(1, 15), endAt: at(1, 19) });
    const { total } = await listEventsFiltered({
      scope: "today",
      now,
      from: new Date(2026, 0, 1),
      to: new Date(2026, 11, 31),
      skip: 0,
      take: 50,
    });
    expect(total).toBe(0);
  });

  it("operable: confirmed events from today on, never quotes, closed, suspended or past ones", async () => {
    const hoy = await makeEvent({ state: "SENADO", startAt: at(14, 15), endAt: at(14, 19) });
    const enCurso = await makeEvent({ state: "EN_CURSO", startAt: at(14, 10), endAt: at(14, 14) });
    const futuro = await makeEvent({ state: "PAGADO", startAt: at(20, 15), endAt: at(20, 19) });
    const reservado = await makeEvent({ state: "RESERVADO", startAt: at(21, 15), endAt: at(21, 19) });
    await makeEvent({ state: "PAGADO", startAt: at(13, 15), endAt: at(13, 19) }); // ended yesterday
    await makeEvent({ state: "PRESUPUESTADO", startAt: at(20, 10), endAt: at(20, 12) });
    await makeEvent({ state: "CERRADO", startAt: at(14, 8), endAt: at(14, 9) });
    await makeEvent({ state: "SUSPENDIDO", startAt: at(22, 15), endAt: at(22, 19) });

    const { rows } = await listEventsFiltered({ scope: "operable", now, skip: 0, take: 50 });

    expect(ids(rows)).toEqual([hoy.id, enCurso.id, futuro.id, reservado.id].sort());
  });

  it("operable: a state filter outside the scope finds nothing", async () => {
    await makeEvent({ state: "PRESUPUESTADO", startAt: at(20, 10), endAt: at(20, 12) });
    const { total } = await listEventsFiltered({
      scope: "operable",
      now,
      state: "PRESUPUESTADO",
      skip: 0,
      take: 50,
    });
    expect(total).toBe(0);
  });

  it("all: no restriction", async () => {
    await makeEvent({ state: "PRESUPUESTADO", startAt: at(1, 10), endAt: at(1, 12) });
    await makeEvent({ state: "CERRADO", startAt: at(2, 10), endAt: at(2, 12) });
    const { total } = await listEventsFiltered({ now, skip: 0, take: 50 });
    expect(total).toBe(2);
  });
});

describe("addProviderAction — the per-event cost is the owner's", () => {
  async function logInAs(role: "ADMIN" | "SUPERVISOR") {
    const user = await makeUser({ role });
    cookieToken = await signToken({ sub: user.id, role }, freshAbsoluteDeadline());
  }

  it("a SUPERVISOR cannot add providers to an event at all", async () => {
    const event = await makeEvent();
    const provider = await makeProvider({ cost: 50000 });
    await logInAs("SUPERVISOR");

    await expect(addProviderAction(event.id, provider.id, 1)).rejects.toMatchObject({
      digest: expect.stringMatching(/404/),
    });
    expect(await prisma.eventProvider.count({ where: { eventId: event.id } })).toBe(0);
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
