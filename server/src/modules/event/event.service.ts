import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import type { EventInput, UpdateEventInput } from "./event.schema.js";
import type { AuthUser } from "../../middleware/auth.js";

const eventDetailInclude = {
  sections: {
    orderBy: { pricePoisha: "desc" as const },
    include: {
      rows: {
        orderBy: { name: "asc" as const },
        include: {
          seats: {
            orderBy: { number: "asc" as const },
          },
        },
      },
    },
  },
};

async function createSeatingTree(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  eventId: string,
  sections: EventInput["sections"],
) {
  const seatsToCreate: {
    id: string;
    eventId: string;
    rowId: string;
    number: number;
  }[] = [];

  for (const sectionInput of sections) {
    const section = await tx.section.create({
      data: {
        eventId,
        name: sectionInput.name,
        pricePoisha: sectionInput.pricePoisha,
      },
    });

    for (const rowInput of sectionInput.rows) {
      const row = await tx.row.create({
        data: {
          sectionId: section.id,
          name: rowInput.name,
        },
      });

      for (let num = 1; num <= rowInput.seats; num++) {
        seatsToCreate.push({
          id: randomUUID(),
          eventId,
          rowId: row.id,
          number: num,
        });
      }
    }
  }

  if (seatsToCreate.length > 0) {
    await tx.seat.createMany({ data: seatsToCreate });
  }
}

const EventService = {
  createEvent: async (input: EventInput) => {
    const { sections, ...eventData } = input;

    return prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: eventData,
      });

      await createSeatingTree(tx, event.id, sections);

      return tx.event.findUniqueOrThrow({
        where: { id: event.id },
        include: eventDetailInclude,
      });
    });
  },

  updateEvent: async (
    id: string,
    organizerId: string,
    input: UpdateEventInput,
  ) => {
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "Event not found");
    }
    if (existing.organizerId !== organizerId) {
      throw new HttpError(403, "You are not allowed to update this event");
    }

    const { sections, ...eventUpdates } = input;

    try {
      return await prisma.$transaction(async (tx) => {
        if (Object.keys(eventUpdates).length > 0) {
          await tx.event.update({
            where: { id },
            data: {
              ...(eventUpdates.name !== undefined && {
                name: eventUpdates.name,
              }),
              ...(eventUpdates.startsAt !== undefined && {
                startsAt: eventUpdates.startsAt,
              }),
              ...(eventUpdates.holdMinutes !== undefined && {
                holdMinutes: eventUpdates.holdMinutes,
              }),
              ...(eventUpdates.maxSeats !== undefined && {
                maxSeats: eventUpdates.maxSeats,
              }),
            },
          });
        }

        if (sections !== undefined) {
          await tx.seat.deleteMany({ where: { eventId: id } });
          await tx.row.deleteMany({ where: { section: { eventId: id } } });
          await tx.section.deleteMany({ where: { eventId: id } });
          await createSeatingTree(tx, id, sections);
        }

        return tx.event.findUniqueOrThrow({
          where: { id },
          include: eventDetailInclude,
        });
      });
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "P2003") {
        throw new HttpError(
          409,
          "Cannot replace seating layout because tickets or holds exist for this event",
        );
      }
      throw err;
    }
  },

  getEvents: async (user?: AuthUser) => {
    const organizerId = user?.role === "ORGANIZER" ? user.id : undefined;

    return prisma.event.findMany({
      ...(organizerId ? { where: { organizerId } } : {}),
      select: {
        id: true,
        name: true,
        startsAt: true,
        holdMinutes: true,
        maxSeats: true,
        organizerId: true,
        sections: {
          orderBy: { pricePoisha: "desc" },
          select: {
            id: true,
            name: true,
            pricePoisha: true,
            rows: {
              select: {
                id: true,
                _count: { select: { seats: true } },
              },
            },
          },
        },
      },
      orderBy: { startsAt: "asc" },
    });
  },

  getEventById: async (id: string, user?: AuthUser) => {
    const event = await prisma.event.findUnique({
      where: { id },
      include: eventDetailInclude,
    });

    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
      throw new HttpError(404, "Event not found");
    }

    return event;
  },
};

export default EventService;
