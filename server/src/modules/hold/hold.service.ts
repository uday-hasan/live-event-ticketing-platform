import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import { publishSeatChange } from "../../lib/realtime.js";
import { Prisma } from "../../generated/prisma/client.js";

type SeatGeometry = {
  id: string;
  rowId: string;
  number: number;
};

type HoldResponse = {
  holdId: string;
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  serverTime: string;
};

type ExpiredByEvent = Map<string, string[]>;

export interface HoldViolation {
  rule: string;
  seats: string[];
  message: string;
}

const HoldService = {
  holdBody(
    id: string,
    eventId: string,
    expiresAt: Date,
    seatIds: string[],
    now: Date,
  ): HoldResponse {
    return {
      holdId: id,
      eventId,
      seatIds,
      expiresAt: expiresAt.toISOString(),
      serverTime: now.toISOString(),
    };
  },

  async expireStaleHolds(
    tx: Prisma.TransactionClient,
    now: Date,
    targetEventId?: string,
  ): Promise<ExpiredByEvent> {
    const expiredSeats = await tx.$queryRaw<
      Array<{ eventId: string; seatId: string }>
    >(Prisma.sql`
      WITH expired_bookings AS (
        UPDATE "Booking"
        SET "status" = 'EXPIRED', "updatedAt" = ${now}
        WHERE "status" = 'HELD'
          AND "holdExpiresAt" <= ${now}
          ${
            targetEventId
              ? Prisma.sql`AND "eventId" = ${targetEventId}`
              : Prisma.empty
          }
        RETURNING "id", "eventId"
      ),
      released_seats AS (
        UPDATE "BookingSeat"
        SET "taken" = false
        WHERE "taken" = true
          AND "bookingId" IN (SELECT "id" FROM expired_bookings)
        RETURNING "bookingId", "seatId"
      )
      SELECT eb."eventId", rs."seatId"
      FROM released_seats rs
      JOIN expired_bookings eb ON eb."id" = rs."bookingId"
    `);

    const byEvent: ExpiredByEvent = new Map();

    for (const row of expiredSeats) {
      const list = byEvent.get(row.eventId) ?? [];
      list.push(row.seatId);
      byEvent.set(row.eventId, list);
    }

    return byEvent;
  },

  async publishExpiredMap(byEvent: ExpiredByEvent): Promise<void> {
    for (const [eventId, seatIds] of byEvent.entries()) {
      if (seatIds.length > 0) {
        await publishSeatChange(eventId, {
          type: "expired",
          seatIds,
        });
      }
    }
  },

  async createHold(
    userId: string,
    eventId: string,
    seatIds: string[],
    idempotencyKey: string,
  ): Promise<HoldResponse> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await HoldService.createHoldAttempt(
          userId,
          eventId,
          seatIds,
          idempotencyKey,
        );
      } catch (error: unknown) {
        const code = (error as { code?: string }).code;

        if (code !== "P2034" && code !== "P2028") {
          throw error;
        }
      }
    }

    return HoldService.createHoldAttempt(
      userId,
      eventId,
      seatIds,
      idempotencyKey,
    );
  },

  async createHoldAttempt(
    userId: string,
    eventId: string,
    seatIds: string[],
    idempotencyKey: string,
  ): Promise<HoldResponse> {
    type TransactionResult = {
      createdHold: HoldResponse;
      expiredByEvent: ExpiredByEvent;
    };

    try {
      const transactionResult = await prisma.$transaction(
        async (tx): Promise<TransactionResult> => {
          const now = new Date();

          // Lock all seats for this event to serialize concurrent holds
          // and lonely-seat checks.
          await tx.$queryRaw(
            Prisma.sql`
              SELECT "id"
              FROM "Seat"
              WHERE "eventId" = ${eventId}
              ORDER BY "id"
              FOR UPDATE
            `,
          );

          // Lazy expiry.
          const expiredByEvent = await HoldService.expireStaleHolds(
            tx,
            now,
            eventId,
          );

          // Idempotency replay check.
          const existing = await tx.booking.findFirst({
            where: {
              customerId: userId,
              idempotencyKey,
            },
            include: {
              seats: {
                select: {
                  seatId: true,
                },
              },
            },
          });

          if (existing) {
            const existingIds = existing.seats
              .map((seat) => seat.seatId)
              .sort();

            const requestedIds = [...seatIds].sort();

            if (
              existing.eventId !== eventId ||
              JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
            ) {
              throw new HttpError(
                422,
                "Idempotency key reused with a different selection",
              );
            }

            const createdHold = HoldService.holdBody(
              existing.id,
              existing.eventId,
              existing.holdExpiresAt!,
              existing.seats.map((seat) => seat.seatId),
              now,
            );

            return {
              createdHold,
              expiredByEvent,
            };
          }

          const event = await tx.event.findUnique({
            where: { id: eventId },
          });

          if (!event) {
            throw new HttpError(404, "Event not found");
          }

          const uniqueIds = [...new Set(seatIds)];

          // Ensure all seats belong to the same event.
          const seats = await tx.seat.findMany({
            where: {
              id: { in: uniqueIds },
              eventId,
            },
            select: {
              id: true,
              rowId: true,
              number: true,
            },
          });

          if (seats.length !== uniqueIds.length) {
            const foundSet = new Set(seats.map((seat) => seat.id));

            const invalid = uniqueIds.filter((id) => !foundSet.has(id));

            throw new HttpError(422, "All seats must belong to the event", [
              {
                rule: "sameEvent",
                seats: invalid,
                message: "All selected seats must belong to this event.",
              },
            ]);
          }

          // Check taken seats.
          const active = await tx.bookingSeat.findMany({
            where: {
              seatId: { in: uniqueIds },
              taken: true,
            },
            select: {
              seatId: true,
            },
          });

          if (active.length > 0) {
            const taken = [
              ...new Set(active.map((seat) => seat.seatId)),
            ].sort();

            throw new HttpError(
              409,
              "Seats already taken",
              taken.map((seatId) => ({
                rule: "taken",
                seats: [seatId],
                message: `${seatId} is already taken.`,
              })),
            );
          }

          // Aggregate all 422 violations.
          const violations: HoldViolation[] = [];

          if (uniqueIds.length !== seatIds.length) {
            violations.push({
              rule: "duplicate",
              seats: uniqueIds,
              message: "A seat cannot be selected twice.",
            });
          }

          if (seatIds.length > event.maxSeats) {
            violations.push({
              rule: "maxSeats",
              seats: seatIds,
              message: `Maximum ${event.maxSeats} seats per booking.`,
            });
          }

          // Lonely seat check across every row in the event.
          const allSeats = await tx.$queryRaw<SeatGeometry[]>(
            Prisma.sql`
              SELECT "id", "rowId", "number"
              FROM "Seat"
              WHERE "eventId" = ${eventId}
              ORDER BY "rowId", "number"
            `,
          );

          const takenRows = await tx.bookingSeat.findMany({
            where: {
              taken: true,
              booking: { eventId },
            },
            select: {
              seatId: true,
            },
          });

          const takenSet = new Set(takenRows.map((seat) => seat.seatId));

          const selectionSet = new Set(uniqueIds);

          const seatsByRow = new Map<string, SeatGeometry[]>();

          for (const seat of allSeats) {
            const list = seatsByRow.get(seat.rowId) ?? [];
            list.push(seat);
            seatsByRow.set(seat.rowId, list);
          }

          const newLonelySeats: string[] = [];

          for (const rowSeats of seatsByRow.values()) {
            for (let i = 0; i < rowSeats.length; i++) {
              const seat = rowSeats[i];

              if (takenSet.has(seat.id) || selectionSet.has(seat.id)) {
                continue;
              }

              const left = i > 0 ? rowSeats[i - 1] : undefined;

              const right =
                i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

              const wasLonelyBefore =
                (!left || takenSet.has(left.id)) &&
                (!right || takenSet.has(right.id));

              if (wasLonelyBefore) {
                continue;
              }

              const leftTakenAfter =
                !left || takenSet.has(left.id) || selectionSet.has(left.id);

              const rightTakenAfter =
                !right || takenSet.has(right.id) || selectionSet.has(right.id);

              if (leftTakenAfter && rightTakenAfter) {
                newLonelySeats.push(seat.id);
              }
            }
          }

          if (newLonelySeats.length > 0) {
            violations.push({
              rule: "lonelySeat",
              seats: newLonelySeats,
              message: `${newLonelySeats.join(", ")} would become a new lonely seat.`,
            });
          }

          if (violations.length > 0) {
            throw new HttpError(
              422,
              "Seat selection violates booking rules",
              violations,
            );
          }

          const holdExpiresAt = new Date(
            now.getTime() + event.holdMinutes * 60 * 1000,
          );

          const booking = await tx.booking.create({
            data: {
              eventId,
              customerId: userId,
              status: "HELD",
              holdCreatedAt: now,
              holdExpiresAt,
              idempotencyKey,
              seats: {
                create: uniqueIds.map((seatId) => ({
                  seatId,
                  taken: true,
                })),
              },
            },
          });

          const createdHold = HoldService.holdBody(
            booking.id,
            eventId,
            holdExpiresAt,
            uniqueIds,
            now,
          );

          return {
            createdHold,
            expiredByEvent,
          };
        },
        {
          isolationLevel: "Serializable",
          maxWait: 5000,
          timeout: 10000,
        },
      );

      // Publish realtime updates AFTER transaction commits.
      await HoldService.publishExpiredMap(transactionResult.expiredByEvent);

      await publishSeatChange(eventId, {
        type: "held",
        seatIds: transactionResult.createdHold.seatIds,
      });

      return transactionResult.createdHold;
    } catch (error: unknown) {
      // Fallback if partial unique index catches a simultaneous race.
      const code = (error as { code?: string }).code;

      if (code === "P2002") {
        const taken = await prisma.bookingSeat.findMany({
          where: {
            seatId: { in: seatIds },
            taken: true,
          },
          select: {
            seatId: true,
          },
        });

        const takenIds = [...new Set(taken.map((seat) => seat.seatId))].sort();

        throw new HttpError(
          409,
          "Seats already taken",
          takenIds.map((seatId) => ({
            rule: "taken",
            seats: [seatId],
            message: `${seatId} is already taken.`,
          })),
        );
      }

      throw error;
    }
  },

  async getHold(userId: string, eventId?: string): Promise<HoldResponse> {
    const now = new Date();

    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now, eventId),
    );

    await HoldService.publishExpiredMap(expiredByEvent);

    const booking = await prisma.booking.findFirst({
      where: {
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
        ...(eventId ? { eventId } : {}),
      },
      include: {
        seats: {
          select: {
            seatId: true,
          },
        },
      },
      orderBy: {
        holdCreatedAt: "desc",
      },
    });

    if (!booking) {
      throw new HttpError(404, "No active hold");
    }

    return HoldService.holdBody(
      booking.id,
      booking.eventId,
      booking.holdExpiresAt!,
      booking.seats.map((seat) => seat.seatId),
      now,
    );
  },

  async deleteHold(
    userId: string,
    holdId: string,
  ): Promise<{ released: true }> {
    type DeleteTransactionResult = {
      eventId: string;
      releasedSeatIds: string[];
      expiredByEvent: ExpiredByEvent;
    };

    const transactionResult = await prisma.$transaction(
      async (tx): Promise<DeleteTransactionResult> => {
        const now = new Date();

        const expiredByEvent = await HoldService.expireStaleHolds(tx, now);

        const booking = await tx.booking.findFirst({
          where: {
            id: holdId,
            customerId: userId,
            status: "HELD",
            holdExpiresAt: { gt: now },
          },
          include: {
            seats: {
              select: {
                seatId: true,
              },
            },
          },
        });

        if (!booking) {
          throw new HttpError(404, "Hold not found or already expired");
        }

        const eventId = booking.eventId;

        const releasedSeatIds = booking.seats.map((seat) => seat.seatId);

        await tx.booking.update({
          where: { id: holdId },
          data: {
            status: "CANCELLED",
            updatedAt: now,
          },
        });

        await tx.bookingSeat.updateMany({
          where: { bookingId: holdId },
          data: {
            taken: false,
            cancelled: true,
          },
        });

        return {
          eventId,
          releasedSeatIds,
          expiredByEvent,
        };
      },
    );

    await HoldService.publishExpiredMap(transactionResult.expiredByEvent);

    await publishSeatChange(transactionResult.eventId, {
      type: "released",
      holdId,
      seatIds: transactionResult.releasedSeatIds,
    });

    return { released: true };
  },
};

export default HoldService;
