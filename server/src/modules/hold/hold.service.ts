import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import { publishSeatChange } from "../../lib/realtime.js";
import PricingService, {
  type PricedBooking,
} from "../pricing/pricing.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import { serverNow } from "../../lib/clock.js";

type SeatGeometry = { id: string; rowId: string; number: number };

export interface HoldViolation {
  rule: string;
  seats: string[];
  message: string;
}

export interface CouponFeedback {
  applied: boolean;
  code: string | null;
  reason?: string;
}

const bookingWithSeatsInclude = {
  seats: {
    include: {
      seat: {
        include: {
          row: {
            include: {
              section: true,
            },
          },
        },
      },
    },
  },
};

function holdBody(
  id: string,
  eventId: string,
  expiresAt: Date,
  seatIds: string[],
  now: Date,
  pricing: PricedBooking,
  couponCode: string | null = null,
  couponFeedback?: CouponFeedback,
) {
  return {
    holdId: id,
    eventId,
    seatIds,
    expiresAt: expiresAt.toISOString(),
    serverTime: now.toISOString(),
    couponCode,
    pricing,
    ...(couponFeedback ? { couponFeedback } : {}),
  };
}

async function computePricingForBooking(
  tx: Prisma.TransactionClient,
  booking: Prisma.BookingGetPayload<{
    include: typeof bookingWithSeatsInclude;
  }>,
  at: Date,
  couponCode?: string,
) {
  const [promotions, feeRule, vatRule] = await Promise.all([
    tx.promotion.findMany({ where: { eventId: booking.eventId } }),
    tx.feeRule.findUnique({ where: { eventId: booking.eventId } }),
    tx.vatRule.findUnique({ where: { eventId: booking.eventId } }),
  ]);

  if (!feeRule || !vatRule) {
    throw new HttpError(500, "Pricing rules not configured for this event");
  }

  const normalizedCoupon = couponCode?.trim().toUpperCase() || undefined;
  const dbCoupon = normalizedCoupon
    ? await tx.coupon.findUnique({
        where: {
          eventId_code: {
            eventId: booking.eventId,
            code: normalizedCoupon,
          },
        },
      })
    : null;

  const priceSeats = booking.seats.map((bs) => ({
    id: bs.seatId,
    rowName: bs.seat.row.name,
    number: bs.seat.number,
    sectionName: bs.seat.row.section.name,
    pricePoisha: bs.seat.row.section.pricePoisha,
  }));

  const pricing = PricingService.priceBooking(
    priceSeats,
    promotions.map((p) => ({
      name: p.name,
      percent: p.percent,
      cutoffAt: p.cutoffAt,
      sectionNames: p.sectionNames,
      minSeats: p.minSeats,
    })),
    dbCoupon
      ? {
          code: dbCoupon.code,
          percent: dbCoupon.percent,
          capPoisha: dbCoupon.capPoisha,
          thresholdPoisha: dbCoupon.thresholdPoisha,
          cutoffAt: dbCoupon.cutoffAt,
        }
      : null,
    at,
    {
      percent: feeRule.percent,
      minPoisha: feeRule.minPoisha,
      maxPoisha: feeRule.maxPoisha,
    },
    { percent: vatRule.percent },
    normalizedCoupon,
  );

  let couponFeedback: CouponFeedback | undefined;
  let effectiveCouponCode: string | null = null;

  if (normalizedCoupon) {
    if (!dbCoupon) {
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" is not valid for this event.`,
      };
    } else if (at.getTime() >= dbCoupon.cutoffAt.getTime()) {
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" has expired.`,
      };
    } else if (pricing.subtotalPoisha < dbCoupon.thresholdPoisha) {
      const minBdt = (dbCoupon.thresholdPoisha / 100).toLocaleString("en-BD");
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" requires a subtotal of at least ৳${minBdt}.`,
      };
    } else if (pricing.discountName === dbCoupon.code) {
      effectiveCouponCode = dbCoupon.code;
      couponFeedback = {
        applied: true,
        code: dbCoupon.code,
        reason: `Coupon "${dbCoupon.code}" applied.`,
      };
    } else {
      couponFeedback = {
        applied: false,
        code: dbCoupon.code,
        reason: `"${pricing.discountName}" gives a larger or equal discount, so it was applied instead.`,
      };
    }
  }

  return { pricing, effectiveCouponCode, couponFeedback };
}

async function persistHoldPricing(
  tx: Prisma.TransactionClient,
  booking: Prisma.BookingGetPayload<{
    include: typeof bookingWithSeatsInclude;
  }>,
  pricing: PricedBooking,
  couponCode: string | null,
) {
  await tx.booking.update({
    where: { id: booking.id },
    data: {
      couponCode,
      grossPoisha: pricing.grossPoisha,
      earlyBirdPoisha: pricing.earlyBirdPoisha,
      discountPoisha: pricing.discountPoisha,
      discountName: pricing.discountName || null,
      feePoisha: pricing.feePoisha,
      vatPoisha: pricing.vatPoisha,
      payablePoisha: pricing.payablePoisha,
    },
  });

  for (const bs of booking.seats) {
    await tx.bookingSeat.update({
      where: { id: bs.id },
      data: { netPoisha: pricing.netPoishaBySeat[bs.seatId] ?? 0 },
    });
  }
}

async function expireStaleHolds(
  tx: Prisma.TransactionClient,
  now: Date,
  targetEventId?: string,
) {
  const expiredSeats = await tx.$queryRaw<
    Array<{ eventId: string; seatId: string }>
  >(Prisma.sql`
    WITH expired_bookings AS (
      UPDATE "Booking"
      SET "status" = 'EXPIRED', "updatedAt" = ${now}
      WHERE "status" = 'HELD'
        AND "holdExpiresAt" <= ${now}
        ${targetEventId ? Prisma.sql`AND "eventId" = ${targetEventId}` : Prisma.empty}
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

  const byEvent = new Map<string, string[]>();
  for (const row of expiredSeats) {
    const list = byEvent.get(row.eventId) ?? [];
    list.push(row.seatId);
    byEvent.set(row.eventId, list);
  }
  return byEvent;
}

async function publishExpiredMap(byEvent: Map<string, string[]>) {
  for (const [eventId, seatIds] of byEvent.entries()) {
    if (seatIds.length > 0) {
      await publishSeatChange(eventId, { type: "expired", seatIds });
    }
  }
}

async function createHold(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code !== "P2034" && code !== "P2028") throw error;
    }
  }
  return createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
}

async function createHoldAttempt(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  let expiredByEvent = new Map<string, string[]>();
  let createdHold: ReturnType<typeof holdBody> | null = null;

  try {
    await prisma.$transaction(
      async (tx) => {
        const now = serverNow();

        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
        );

        expiredByEvent = await expireStaleHolds(tx, now, eventId);

        const existing = await tx.booking.findFirst({
          where: { customerId: userId, idempotencyKey },
          include: bookingWithSeatsInclude,
        });
        if (existing) {
          const existingIds = existing.seats.map((s) => s.seatId).sort();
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

          const { pricing } = await computePricingForBooking(
            tx,
            existing,
            existing.holdCreatedAt ?? now,
            existing.couponCode ?? undefined,
          );

          createdHold = holdBody(
            existing.id,
            existing.eventId,
            existing.holdExpiresAt!,
            existing.seats.map((s) => s.seatId),
            now,
            pricing,
            existing.couponCode,
          );
          return;
        }

        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) throw new HttpError(404, "Event not found");

        const uniqueIds = [...new Set(seatIds)];

        const seats = await tx.seat.findMany({
          where: { id: { in: uniqueIds }, eventId },
          select: { id: true, rowId: true, number: true },
        });
        const validSeatIds = seats.map((s) => s.id);

        if (validSeatIds.length > 0) {
          const active = await tx.bookingSeat.findMany({
            where: { seatId: { in: validSeatIds }, taken: true },
            select: { seatId: true },
          });
          if (active.length > 0) {
            const taken = [...new Set(active.map((s) => s.seatId))].sort();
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
        }

        const violations: HoldViolation[] = [];

        if (seats.length !== uniqueIds.length) {
          const foundSet = new Set(validSeatIds);
          const invalid = uniqueIds.filter((sid) => !foundSet.has(sid));
          violations.push({
            rule: "sameEvent",
            seats: invalid,
            message: "All selected seats must belong to this event.",
          });
        }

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

        const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
          SELECT "id", "rowId", "number"
          FROM "Seat"
          WHERE "eventId" = ${eventId}
          ORDER BY "rowId", "number"
        `);

        const takenRows = await tx.bookingSeat.findMany({
          where: { taken: true, booking: { eventId } },
          select: { seatId: true },
        });
        const takenSet = new Set(takenRows.map((s) => s.seatId));
        const selectionSet = new Set(validSeatIds);

        const seatsByRow = new Map<string, SeatGeometry[]>();
        for (const s of allSeats) {
          const list = seatsByRow.get(s.rowId) ?? [];
          list.push(s);
          seatsByRow.set(s.rowId, list);
        }

        const newLonelySeats: string[] = [];
        for (const rowSeats of seatsByRow.values()) {
          for (let i = 0; i < rowSeats.length; i++) {
            const seat = rowSeats[i];
            if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

            const left = i > 0 ? rowSeats[i - 1] : undefined;
            const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

            const wasLonelyBefore =
              (!left || takenSet.has(left.id)) &&
              (!right || takenSet.has(right.id));
            if (wasLonelyBefore) continue;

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

        const created = await tx.booking.create({
          data: {
            eventId,
            customerId: userId,
            status: "HELD",
            holdCreatedAt: now,
            holdExpiresAt,
            idempotencyKey,
            seats: {
              create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
            },
          },
          include: bookingWithSeatsInclude,
        });

        const { pricing } = await computePricingForBooking(tx, created, now);
        await persistHoldPricing(tx, created, pricing, null);

        createdHold = holdBody(
          created.id,
          eventId,
          holdExpiresAt,
          uniqueIds,
          now,
          pricing,
          null,
        );
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      const taken = await prisma.bookingSeat.findMany({
        where: { seatId: { in: seatIds }, taken: true },
        select: { seatId: true },
      });
      const takenIds = [...new Set(taken.map((s) => s.seatId))].sort();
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
    throw err;
  }

  await publishExpiredMap(expiredByEvent);
  if (createdHold) {
    await publishSeatChange(eventId, {
      type: "held",
      seatIds: (createdHold as ReturnType<typeof holdBody>).seatIds,
    });
  }

  return createdHold!;
}

async function getHold(userId: string, eventId?: string) {
  const now = serverNow();

  return prisma.$transaction(async (tx) => {
    const expiredByEvent = await expireStaleHolds(tx, now, eventId);
    await publishExpiredMap(expiredByEvent);

    const booking = await tx.booking.findFirst({
      where: {
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
        ...(eventId ? { eventId } : {}),
      },
      include: bookingWithSeatsInclude,
      orderBy: { holdCreatedAt: "desc" },
    });

    if (!booking) throw new HttpError(404, "No active hold");

    const { pricing } = await computePricingForBooking(
      tx,
      booking,
      booking.holdCreatedAt ?? now,
      booking.couponCode ?? undefined,
    );

    return holdBody(
      booking.id,
      booking.eventId,
      booking.holdExpiresAt!,
      booking.seats.map((s) => s.seatId),
      now,
      pricing,
      booking.couponCode,
    );
  });
}

async function checkoutHold(
  userId: string,
  holdId: string,
  couponCode?: string,
) {
  const now = serverNow();

  return prisma.$transaction(async (tx) => {
    const expiredByEvent = await expireStaleHolds(tx, now);
    await publishExpiredMap(expiredByEvent);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
      include: bookingWithSeatsInclude,
    });

    if (!booking) {
      throw new HttpError(404, "Hold not found or already expired");
    }

    const at = booking.holdCreatedAt ?? now;
    const { pricing, effectiveCouponCode, couponFeedback } =
      await computePricingForBooking(tx, booking, at, couponCode);

    await persistHoldPricing(tx, booking, pricing, effectiveCouponCode);

    return holdBody(
      booking.id,
      booking.eventId,
      booking.holdExpiresAt!,
      booking.seats.map((s) => s.seatId),
      now,
      pricing,
      effectiveCouponCode,
      couponFeedback,
    );
  });
}

async function deleteHold(userId: string, holdId: string) {
  let eventId = "";
  let releasedSeatIds: string[] = [];
  let expiredByEvent = new Map<string, string[]>();

  await prisma.$transaction(async (tx) => {
    const now = serverNow();
    expiredByEvent = await expireStaleHolds(tx, now);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
      include: { seats: { select: { seatId: true } } },
    });

    if (!booking) {
      throw new HttpError(404, "Hold not found or already expired");
    }

    eventId = booking.eventId;
    releasedSeatIds = booking.seats.map((s) => s.seatId);

    await tx.booking.update({
      where: { id: holdId },
      data: { status: "CANCELLED", updatedAt: now },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: holdId },
      data: { taken: false, cancelled: true },
    });
  });

  await publishExpiredMap(expiredByEvent);
  await publishSeatChange(eventId, {
    type: "released",
    holdId,
    seatIds: releasedSeatIds,
  });

  return { released: true };
}

const HoldService = {
  expireStaleHolds,
  publishExpiredMap,
  createHold,
  getHold,
  checkoutHold,
  deleteHold,
};

export default HoldService;
