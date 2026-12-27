// Seeds whichever database DATABASE_URL points at (dev.db by default, e2e.db
// for the e2e suite) through the app's shared client. dotenv only fills what
// the caller didn't set, so an explicit DATABASE_URL / ADMIN_* wins.
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { computeEventFinancials } from "../lib/events/financials";

async function main() {
  console.log("Seeding database…");

  // ─── Event types ──────────────────────────────────────────────────────────
  const eventTypes = ["Cumpleaños", "Aniversario", "Empresarial", "Baby shower", "Egreso"];
  for (const name of eventTypes) {
    await prisma.eventType.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // ─── Accounts ─────────────────────────────────────────────────────────────
  const accountSeed = [
    { name: "Caja", description: "Efectivo en mano" },
    { name: "Banco", description: "Cuenta bancaria principal" },
    { name: "Mercado Pago", description: "Billetera virtual" },
  ];
  const accounts: Record<string, string> = {};
  for (const a of accountSeed) {
    const existing = await prisma.account.findFirst({ where: { name: a.name } });
    const acc = existing ?? (await prisma.account.create({ data: a }));
    accounts[a.name] = acc.id;
  }

  // ─── Proveedores (insumos — supplies not tied to events) ────────────────────
  // Suppliers of consumables (gaseosas, gas, baño). Their purchasing/stock flow
  // is a later phase; here they just seed the catalog. NOT linked to services.
  const proveedorSeed = [
    { name: "Distribuidora Gaseosas", phone: "+54 11 1111-1111" },
    { name: "Gas del Sur", phone: "+54 11 2222-2222" },
    { name: "Insumos Baño SRL", phone: "+54 11 3333-3333" },
  ];
  for (const p of proveedorSeed) {
    const existing = await prisma.proveedor.findFirst({ where: { name: p.name } });
    if (!existing) await prisma.proveedor.create({ data: p });
  }

  // ─── Prestadores (Provider — external service providers + direct assignees) ──
  // Includes both directly-assignable prestadores (DJ, animadora) and the ones
  // that back a service (catering, decoración, repostería). Created before
  // services because a service may reference its backing prestador.
  const providerSeed = [
    { name: "Lucas Pérez", role: "DJ", cost: 800000 },
    { name: "Mariana Gómez", role: "Animadora", cost: 700000 },
    { name: "Carlos Ruiz", role: "Fotógrafo", cost: 1000000 },
    { name: "Pastelería Dulce", role: "Repostería", cost: 800000 },
    { name: "Decoradora Magia", role: "Decoración", cost: 400000 },
    { name: "Catering Sabores", role: "Catering", cost: 600000 },
  ];
  const providers: Record<string, string> = {};
  for (const p of providerSeed) {
    const existing = await prisma.provider.findFirst({ where: { name: p.name } });
    const prov = existing ?? (await prisma.provider.create({ data: p }));
    providers[p.name] = prov.id;
  }

  // ─── Services ─────────────────────────────────────────────────────────────
  // Money is stored in cents (centavos). A service may be backed by a prestador
  // (its cost is what the venue owes that prestador when the service is used).
  const serviceSeed = [
    { name: "Salón (3 hs)", cost: 500000, price: 2500000, prestadorId: null },
    { name: "Torta temática", cost: 800000, price: 1800000, prestadorId: providers["Pastelería Dulce"] },
    { name: "Decoración con globos", cost: 400000, price: 1200000, prestadorId: providers["Decoradora Magia"] },
    { name: "Catering kids", cost: 600000, price: 1500000, prestadorId: providers["Catering Sabores"] },
    { name: "Animación", cost: 0, price: 1000000, prestadorId: null },
    { name: "Fotografía", cost: 0, price: 1400000, prestadorId: null },
  ];
  const services: Record<string, string> = {};
  for (const s of serviceSeed) {
    const existing = await prisma.service.findFirst({ where: { name: s.name } });
    const svc = existing ?? (await prisma.service.create({ data: s }));
    services[s.name] = svc.id;
  }

  // ─── Staff (internal hourly-paid employees) ───────────────────────────────
  // hourlyRate in cents/hour.
  const staffSeed = [
    { name: "Ana Torres", role: "Mozo", hourlyRate: 250000 },
    { name: "Diego Sosa", role: "Coordinador", hourlyRate: 400000 },
    { name: "Romina Díaz", role: "Limpieza", hourlyRate: 200000 },
  ];
  const staff: Record<string, string> = {};
  for (const s of staffSeed) {
    const existing = await prisma.staff.findFirst({ where: { name: s.name } });
    const row = existing ?? (await prisma.staff.create({ data: s }));
    staff[s.name] = row.id;
  }

  // ─── Clients ──────────────────────────────────────────────────────────────
  const clientSeed = [
    { name: "Familia García", phone: "+54 11 5555-1234", email: "garcia@example.com" },
    { name: "Familia López", phone: "+54 11 5555-5678", email: "lopez@example.com" },
    { name: "Familia Martínez", phone: "+54 11 5555-9999", email: "martinez@example.com" },
  ];
  const clients: Record<string, string> = {};
  for (const c of clientSeed) {
    const existing = await prisma.client.findFirst({ where: { name: c.name } });
    const cli = existing ?? (await prisma.client.create({ data: c }));
    clients[c.name] = cli.id;
  }

  // ─── Sample events (only if events table is empty) ────────────────────────
  const eventCount = await prisma.event.count();
  if (eventCount === 0) {
    const now = new Date();
    const day = (offset: number, h = 16) => {
      const d = new Date(now);
      d.setDate(d.getDate() + offset);
      d.setHours(h, 0, 0, 0);
      return d;
    };

    // Lines carry their own copy of the catalog values, as the app does.
    const serviceLine = (name: string) => {
      const { cost, price } = serviceSeed.find((s) => s.name === name)!;
      return { serviceId: services[name], qty: 1, cost, price };
    };
    const providerLine = (name: string) => ({
      providerId: providers[name],
      cost: providerSeed.find((p) => p.name === name)!.cost,
    });
    const staffRate = (name: string) => ({
      staffId: staff[name],
      hourlyRate: staffSeed.find((s) => s.name === name)!.hourlyRate,
    });

    await prisma.event.create({
      data: {
        name: "Cumple Mateo (5 años)",
        eventType: "Cumpleaños",
        clientName: "Familia García",
        clientId: clients["Familia García"],
        startAt: day(7, 15),
        endAt: day(7, 18),
        state: "RESERVADO",
        services: {
          create: [
            serviceLine("Salón (3 hs)"),
            serviceLine("Torta temática"),
            serviceLine("Animación"),
          ],
        },
        providers: {
          create: [providerLine("Mariana Gómez")],
        },
        // Future event: hours only estimated → "falta registro de empleados".
        staff: {
          create: [
            { ...staffRate("Ana Torres"), estMinutes: 300 },
            { ...staffRate("Diego Sosa"), estMinutes: 240 },
          ],
        },
      },
    });

    await prisma.event.create({
      data: {
        name: "Baby shower Sofía",
        eventType: "Baby shower",
        clientName: "Familia López",
        clientId: clients["Familia López"],
        startAt: day(14, 17),
        endAt: day(14, 20),
        state: "PRESUPUESTADO",
        services: {
          create: [
            serviceLine("Salón (3 hs)"),
            serviceLine("Catering kids"),
          ],
        },
      },
    });

    await prisma.event.create({
      data: {
        name: "Cumple Lucía (3 años)",
        eventType: "Cumpleaños",
        clientName: "Familia Martínez",
        clientId: clients["Familia Martínez"],
        startAt: day(-7, 16),
        endAt: day(-7, 19),
        state: "PAGADO",
        services: {
          create: [
            serviceLine("Salón (3 hs)"),
            serviceLine("Decoración con globos"),
            serviceLine("Fotografía"),
          ],
        },
        providers: {
          create: [providerLine("Carlos Ruiz")],
        },
        // Past event: real hours logged (registered).
        staff: {
          create: [
            { ...staffRate("Ana Torres"), estMinutes: 300, actualMinutes: 330 },
            { ...staffRate("Romina Díaz"), estMinutes: 120, actualMinutes: 120 },
          ],
        },
      },
    });
  }

  // Price is never set by hand — derive each event's totalPrice from its service
  // lines minus bonificados, mirroring recomputeEventTotalPrice() in the app.
  const allEvents = await prisma.event.findMany({
    include: {
      services: true,
      bonificados: true,
    },
  });
  for (const event of allEvents) {
    const { subtotal } = computeEventFinancials({
      services: event.services,
      providers: [],
      bonificados: event.bonificados,
      staff: [],
    });
    if (subtotal !== event.totalPrice) {
      await prisma.event.update({ where: { id: event.id }, data: { totalPrice: subtotal } });
    }
  }

  // ─── Admin user ───────────────────────────────────────────────────────────
  // The login credential lives in the DB (rotatable from the UI); ADMIN_EMAIL /
  // ADMIN_PASSWORD_HASH are only the bootstrap source. An existing row is left
  // untouched so a rotated password survives re-seeding.
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminHash = process.env.ADMIN_PASSWORD_HASH;
  if (adminEmail && adminHash) {
    const existing = await prisma.user.findFirst();
    if (!existing) {
      await prisma.user.create({
        data: { email: adminEmail, passwordHash: adminHash, name: "Administrador", role: "ADMIN" },
      });
      console.log(`Admin user created: ${adminEmail}`);
    }
  } else {
    console.warn("ADMIN_EMAIL / ADMIN_PASSWORD_HASH not set — no admin user seeded.");
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
