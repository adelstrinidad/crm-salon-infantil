import { prisma } from "@/lib/prisma";

// Waive a service at the price this event charges for it, or at the catalog's
// current price when the event doesn't include it.
export async function addBonificadoToEvent(eventId: string, serviceId: string, qty = 1) {
  const where = { eventId_serviceId: { eventId, serviceId } };
  const charged = await prisma.eventService.findUnique({ where });
  const { price } = charged ?? (await prisma.service.findUniqueOrThrow({ where: { id: serviceId } }));
  return prisma.eventBonificado.upsert({
    where,
    create: { eventId, serviceId, qty, price },
    update: { qty },
  });
}

export async function removeBonificadoFromEvent(eventId: string, serviceId: string) {
  return prisma.eventBonificado.delete({
    where: { eventId_serviceId: { eventId, serviceId } },
  });
}
