import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";

export { prisma };

// Wipe every table between tests so each test starts from a known-empty DB.
// Order matters: delete children (rows with foreign keys) before their parents.
//   Movement → eventId/accountId    EventService/Bonificado/Provider → eventId/serviceId/providerId
//   Event → clientId                 Service → prestadorId (Provider)
export async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.removedEventLine.deleteMany();
  await prisma.removedConsumo.deleteMany();
  await prisma.reversedPayment.deleteMany();
  await prisma.movement.deleteMany();
  await prisma.eventConsumo.deleteMany();
  await prisma.eventService.deleteMany();
  await prisma.eventBonificado.deleteMany();
  await prisma.eventProvider.deleteMany();
  await prisma.eventStaff.deleteMany();
  await prisma.event.deleteMany();
  await prisma.service.deleteMany();
  await prisma.provider.deleteMany();
  await prisma.staff.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.compraLine.deleteMany();
  await prisma.compra.deleteMany();
  await prisma.proveedor.deleteMany();
  await prisma.insumo.deleteMany();
  await prisma.account.deleteMany();
  await prisma.client.deleteMany();
  await prisma.eventType.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.appSetting.deleteMany();
}

// ── Factories ──────────────────────────────────────────────────────────────
// Insert a minimal valid row; accept overrides for the fields a test cares
// about. All money is in integer cents. Each returns the created row.

let seq = 0;
const uniq = () => `${Date.now()}-${seq++}`;

export function makeAccount(overrides: Partial<{ name: string; description: string }> = {}) {
  return prisma.account.create({
    data: { name: `Caja ${uniq()}`, ...overrides },
  });
}

export function makeEventType(overrides: Partial<{ name: string }> = {}) {
  // name is unique, so the default generates a distinct value per call.
  return prisma.eventType.create({
    data: { name: `Tipo ${uniq()}`, ...overrides },
  });
}

export function makeClient(
  overrides: Partial<{
    name: string;
    dni: string;
    phone: string;
    email: string;
    address: string;
    notes: string;
  }> = {}
) {
  return prisma.client.create({
    data: { name: `Cliente ${uniq()}`, ...overrides },
  });
}

export function makeProveedor(
  overrides: Partial<{
    name: string;
    description: string;
    phone: string;
    email: string;
  }> = {}
) {
  return prisma.proveedor.create({
    data: { name: `Proveedor ${uniq()}`, ...overrides },
  });
}

export function makeInsumo(
  overrides: Partial<{
    name: string;
    unit: string;
    stockQty: number;
    minStock: number;
    eventPrice: number;
    notes: string;
  }> = {}
) {
  return prisma.insumo.create({
    data: { name: `Insumo ${uniq()}`, ...overrides },
  });
}

export function makeService(
  overrides: Partial<{
    name: string;
    description: string;
    cost: number;
    price: number;
    prestadorId: string;
  }> = {}
) {
  return prisma.service.create({
    data: { name: `Servicio ${uniq()}`, cost: 0, price: 0, ...overrides },
  });
}

export function makeProvider(overrides: Partial<{ name: string; cost: number; role: string }> = {}) {
  return prisma.provider.create({
    data: { name: `Prestador ${uniq()}`, cost: 0, ...overrides },
  });
}

export function makeStaff(
  overrides: Partial<{ name: string; role: string; hourlyRate: number; active: boolean }> = {}
) {
  // hourlyRate in cents/hour.
  return prisma.staff.create({
    data: { name: `Empleado ${uniq()}`, hourlyRate: 0, ...overrides },
  });
}

type EventOverrides = Partial<{
  name: string;
  eventType: string;
  clientName: string;
  startAt: Date;
  endAt: Date;
  state:
    | "PRESUPUESTADO"
    | "RESERVADO"
    | "SENADO"
    | "PAGADO"
    | "EN_CURSO"
    | "CERRADO"
    | "SUSPENDIDO";
  totalPrice: number;
  consumosStartedAt: Date;
  consumosClosedAt: Date;
  consumosPaidAt: Date;
}>;

export function makeEvent(overrides: EventOverrides = {}) {
  const startAt = overrides.startAt ?? new Date("2026-06-01T15:00:00");
  return prisma.event.create({
    data: {
      name: `Evento ${uniq()}`,
      eventType: "Cumpleaños",
      clientName: "Cliente Test",
      startAt,
      endAt: overrides.endAt ?? new Date(startAt.getTime() + 3 * 60 * 60 * 1000),
      totalPrice: 0,
      ...overrides,
    },
  });
}

// A login user. `approvalCode` is plaintext here and stored hashed, the same
// way /cuenta stores it. createdAt can be pinned to control "oldest ADMIN".
export async function makeUser(
  overrides: Partial<{
    name: string;
    email: string;
    role: "ADMIN" | "SUPERVISOR" | "PERSONAL";
    active: boolean;
    approvalCode: string;
    createdAt: Date;
  }> = {}
) {
  const { approvalCode, ...data } = overrides;
  const id = uniq();
  return prisma.user.create({
    data: {
      name: `Usuario ${id}`,
      email: `usuario-${id}@salon.local`,
      passwordHash: await hashPassword("claveDeTest1"),
      role: "PERSONAL",
      ...data,
      approvalCodeHash: approvalCode ? await hashPassword(approvalCode) : null,
    },
  });
}

export function makeMovement(
  accountId: string,
  overrides: Partial<{
    type:
      | "INGRESO"
      | "EGRESO"
      | "TRANSFERENCIA"
      | "ARQUEO"
      | "INVERSION"
      | "RETIRO";
    kind: string;
    description: string;
    amount: number;
    date: Date;
    toAccountId: string;
    eventId: string;
    reversedAt: Date;
  }> = {}
) {
  return prisma.movement.create({
    data: {
      accountId,
      type: "INGRESO",
      amount: 0,
      date: new Date("2026-06-01"),
      ...overrides,
    },
  });
}

// Who an audited service call is attributed to, for tests that exercise the
// service directly (the audit columns are snapshots — no real user needed).
export const TEST_ACTOR = { id: "test-actor", name: "Actor de test" };
export const TEST_ACTORS = { actor: TEST_ACTOR, approver: TEST_ACTOR };
