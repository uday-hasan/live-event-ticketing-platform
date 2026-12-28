import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import type { EventInput, UpdateEventInput } from "./event.schema.js";
import type { AuthUser } from "../../middleware/auth.js";
import HoldService from "../hold/hold.service.js";
import { createRealtimeRedis, publishSeatChange } from "../../lib/realtime.js";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import jwt from "jsonwebtoken";
import { serverNow } from "../../lib/clock.js";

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

function isSameSeatingLayout(
  existingSections: Array<{
    name: string;
    pricePoisha: number;
    rows: Array<{ name: string; seats: Array<{ id: string }> }>;
  }>,
  nextSections: UpdateEventInput["sections"],
): boolean {
  if (!nextSections || existingSections.length !== nextSections.length) {
    return false;
  }

  const normalize = (
    secs: Array<{
      name: string;
      pricePoisha: number;
      rows: Array<{ name: string; seatCount: number }>;
    }>,
  ) =>
    [...secs]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({
        name: s.name,
        pricePoisha: s.pricePoisha,
        rows: [...s.rows]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((r) => ({ name: r.name, seatCount: r.seatCount })),
      }));

  const currentNorm = normalize(
    existingSections.map((s) => ({
      name: s.name,
      pricePoisha: s.pricePoisha,
      rows: s.rows.map((r) => ({ name: r.name, seatCount: r.seats.length })),
    })),
  );

  const nextNorm = normalize(
    nextSections.map((s) => ({
      name: s.name,
      pricePoisha: s.pricePoisha,
      rows: s.rows.map((r) => ({ name: r.name, seatCount: r.seats })),
    })),
  );

  return JSON.stringify(currentNorm) === JSON.stringify(nextNorm);
}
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
    const {
      sections,
      feeRule,
      vatRule,
      refundTiers,
      promotions,
      coupons,
      ...eventData
    } = input;

    return prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: eventData,
      });

      await tx.feeRule.create({
        data: {
          eventId: event.id,
          percent: feeRule?.percent ?? 2.5,
          minPoisha: feeRule?.minPoisha ?? 4_000,
          maxPoisha: feeRule?.maxPoisha ?? 15_000,
        },
      });

      await tx.vatRule.create({
        data: {
          eventId: event.id,
          percent: vatRule?.percent ?? 5,
        },
      });

      await tx.refundTier.createMany({
        data: (
          refundTiers ?? [
            { hours: 72, percent: 90 },
            { hours: 24, percent: 50 },
          ]
        ).map((tier) => ({
          eventId: event.id,
          hours: tier.hours,
          percent: tier.percent,
        })),
      });

      if (promotions && promotions.length > 0) {
        await tx.promotion.createMany({
          data: promotions.map((p) => ({
            eventId: event.id,
            name: p.name,
            percent: p.percent,
            cutoffAt: p.cutoffAt,
            sectionNames: p.sectionNames,
            minSeats: p.minSeats ?? 1,
          })),
        });
      }

      if (coupons && coupons.length > 0) {
        await tx.coupon.createMany({
          data: coupons.map((c) => ({
            eventId: event.id,
            code: c.code.toUpperCase(),
            percent: c.percent,
            capPoisha: c.capPoisha,
            thresholdPoisha: c.thresholdPoisha,
            cutoffAt: c.cutoffAt,
          })),
        });
      }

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
    const existing = await prisma.event.findUnique({
      where: { id },
      include: eventDetailInclude,
    });
    if (!existing) {
      throw new HttpError(404, "Event not found");
    }
    if (existing.organizerId !== organizerId) {
      throw new HttpError(403, "You are not allowed to update this event");
    }

    const { sections, ...eventUpdates } = input;
    const layoutChanged =
      sections !== undefined &&
      !isSameSeatingLayout(existing.sections, sections);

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

        if (layoutChanged && sections) {
          const now = serverNow();
          await HoldService.expireStaleHolds(tx, now, id);

          const blockingBookings = await tx.booking.count({
            where: {
              eventId: id,
              status: { notIn: ["EXPIRED", "CANCELLED"] },
            },
          });

          if (blockingBookings > 0) {
            throw new HttpError(
              409,
              "Cannot replace seating layout because active holds or bookings exist for this event",
            );
          }

          await tx.bookingSeat.deleteMany({
            where: {
              seat: {
                OR: [{ eventId: id }, { row: { section: { eventId: id } } }],
              },
              booking: { status: { in: ["EXPIRED", "CANCELLED"] } },
            },
          });

          await tx.seat.deleteMany({
            where: {
              OR: [{ eventId: id }, { row: { section: { eventId: id } } }],
            },
          });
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
      if (err instanceof HttpError) throw err;
      const code = (err as { code?: string }).code;
      if (code === "P2003") {
        console.error("Update event FK error:", err);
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

  getEventSeats: async (eventId: string, user?: AuthUser) => {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: eventDetailInclude,
    });

    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
      throw new HttpError(404, "Event not found");
    }

    const now = serverNow();
    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now, eventId),
    );
    await HoldService.publishExpiredMap(expiredByEvent);

    const takenRows = await prisma.bookingSeat.findMany({
      where: { taken: true, booking: { eventId } },
      select: { seatId: true },
    });
    const takenSet = new Set(takenRows.map((s) => s.seatId));

    return {
      event,
      seats: event.sections.flatMap((section) =>
        section.rows.flatMap((row) =>
          row.seats.map((seat) => ({
            id: seat.id,
            section: section.name,
            pricePoisha: section.pricePoisha,
            row: row.name,
            number: seat.number,
            taken: takenSet.has(seat.id),
          })),
        ),
      ),
      serverTime: now.toISOString(),
    };
  },

  verifyStreamAccess: async (eventId: string, rawToken?: string) => {
    if (!rawToken) {
      throw new HttpError(401, "Unauthorized");
    }

    let payload: AuthUser;
    try {
      payload = jwt.verify(rawToken, env.JWT_SECRET!) as AuthUser;
    } catch {
      throw new HttpError(401, "Invalid token");
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true },
    });
    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (payload.role === "ORGANIZER" && event.organizerId !== payload.id) {
      throw new HttpError(404, "Event not found");
    }
  },

  subscribeSeatStream: async (eventId: string, req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ eventId })}\n\n`);

    const subscriber = createRealtimeRedis();
    const channel = `event:${eventId}`;

    const onMessage = (ch: string, message: string) => {
      if (ch !== channel) return;
      res.write(`event: seatChange\ndata: ${message}\n\n`);
    };

    const heartbeat = setInterval(() => {
      res.write(`: heartbeat\n\n`);
    }, 20_000);

    const cleanup = async () => {
      clearInterval(heartbeat);
      subscriber.off("message", onMessage);
      try {
        await subscriber.unsubscribe(channel);
        await subscriber.quit();
      } catch {
        subscriber.disconnect();
      }
      if (!res.writableEnded) {
        res.end();
      }
    };

    req.on("close", () => {
      void cleanup();
    });

    try {
      subscriber.on("message", onMessage);
      await subscriber.subscribe(channel);
    } catch (err) {
      console.error("SSE subscribe error:", err);
      await cleanup();
    }
  },
};

export default EventService;
