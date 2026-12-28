import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { publishSeatChange } from "../../lib/realtime.js";
import { HttpError } from "../../middleware/error.js";
import HoldService from "../hold/hold.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import PricingService from "../pricing/pricing.service.js";
import { refundPerSeat } from "../pricing/refund.js";
import { serverNow } from "../../lib/clock.js";

const bookingDetailInclude = {
  event: {
    select: {
      id: true,
      name: true,
      startsAt: true,
    },
  },
  seats: {
    include: {
      ticket: true,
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

async function computeRefundPreview(
  tx: Prisma.TransactionClient,
  customerId: string,
  bookingId: string,
  seatIds: string[],
  now: Date,
) {
  const uniqueSeatIds = [...new Set(seatIds)];
  if (uniqueSeatIds.length !== seatIds.length) {
    throw new HttpError(400, "Duplicate seatIds in refund request");
  }

  const booking = await tx.booking.findFirst({
    where: { id: bookingId, customerId },
    include: { event: true, seats: true },
  });

  if (!booking) throw new HttpError(404, "Booking not found");
  if (booking.status !== "PAID") {
    throw new HttpError(409, "Only paid bookings can be refunded");
  }

  const seatMap = new Map(booking.seats.map((s) => [s.seatId, s]));
  for (const seatId of uniqueSeatIds) {
    const bs = seatMap.get(seatId);
    if (!bs) {
      throw new HttpError(422, "Seat does not belong to this booking");
    }
    if (bs.cancelled) {
      throw new HttpError(409, "Seat cannot be refunded twice");
    }
  }

  const tiers = await tx.refundTier.findMany({
    where: { eventId: booking.eventId },
    orderBy: { hours: "desc" },
  });

  const seats = uniqueSeatIds.map((seatId) => {
    const bs = seatMap.get(seatId)!;
    const netPoisha = bs.netPoisha ?? 0;
    return {
      seatId,
      netPoisha,
      refundPoisha: refundPerSeat(
        netPoisha,
        booking.event.startsAt,
        now,
        tiers.map((t) => ({ hours: t.hours, percent: t.percent })),
      ),
    };
  });

  return {
    eventId: booking.eventId,
    bookingId,
    seatIds: seats.map((s) => s.seatId),
    refundPoisha: seats.reduce((sum, s) => sum + s.refundPoisha, 0),
    seats,
    totalSeatsInBooking: booking.seats.length,
  };
}

function generateTicketCode(): string {
  return `TKT-${randomBytes(4).toString("hex").toUpperCase()}`;
}

const BookingService = {
  payHold: async (customerId: string, holdId: string, couponCode?: string) => {
    const now = serverNow();

    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now),
    );
    await HoldService.publishExpiredMap(expiredByEvent);

    const paidBooking = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Booking" WHERE "id" = ${holdId} FOR UPDATE`,
        );

        const booking = await tx.booking.findUnique({
          where: { id: holdId },
          include: {
            seats: {
              include: {
                seat: {
                  include: {
                    row: { include: { section: true } },
                  },
                },
              },
            },
          },
        });

        if (!booking || booking.customerId !== customerId) {
          throw new HttpError(404, "Hold not found");
        }
        if (
          booking.status === "EXPIRED" ||
          !booking.holdExpiresAt ||
          booking.holdExpiresAt <= now
        ) {
          throw new HttpError(
            409,
            "Hold has expired. Please select seats again.",
          );
        }
        if (booking.status === "CANCELLED") {
          throw new HttpError(409, "Hold was cancelled");
        }
        if (booking.status === "PAID") {
          throw new HttpError(409, "Booking is already paid");
        }
        if (booking.status !== "HELD") {
          throw new HttpError(
            409,
            `Cannot pay booking in ${booking.status} state`,
          );
        }

        const [promotions, feeRule, vatRule] = await Promise.all([
          tx.promotion.findMany({ where: { eventId: booking.eventId } }),
          tx.feeRule.findUnique({ where: { eventId: booking.eventId } }),
          tx.vatRule.findUnique({ where: { eventId: booking.eventId } }),
        ]);

        if (!feeRule || !vatRule) {
          throw new HttpError(
            500,
            "Pricing rules not configured for this event",
          );
        }

        const effectiveCouponInput =
          couponCode ?? booking.couponCode ?? undefined;
        const normalizedCoupon = effectiveCouponInput?.trim().toUpperCase();
        const coupon = normalizedCoupon
          ? await tx.coupon.findUnique({
              where: {
                eventId_code: {
                  eventId: booking.eventId,
                  code: normalizedCoupon,
                },
              },
            })
          : null;

        const at = booking.holdCreatedAt ?? now;
        const priceSeats = booking.seats.map((bs) => ({
          id: bs.seatId,
          rowName: bs.seat.row.name,
          number: bs.seat.number,
          sectionName: bs.seat.row.section.name,
          pricePoisha: bs.seat.row.section.pricePoisha,
        }));

        const priced = PricingService.priceBooking(
          priceSeats,
          promotions.map((p) => ({
            name: p.name,
            percent: p.percent,
            cutoffAt: p.cutoffAt,
            sectionNames: p.sectionNames,
            minSeats: p.minSeats,
          })),
          coupon
            ? {
                code: coupon.code,
                percent: coupon.percent,
                capPoisha: coupon.capPoisha,
                thresholdPoisha: coupon.thresholdPoisha,
                cutoffAt: coupon.cutoffAt,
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

        const updated = await tx.booking.updateMany({
          where: {
            id: holdId,
            customerId,
            status: "HELD",
            holdExpiresAt: { gt: now },
          },
          data: {
            status: "PAID",
            couponCode: normalizedCoupon ?? null,
            grossPoisha: priced.grossPoisha,
            earlyBirdPoisha: priced.earlyBirdPoisha,
            discountPoisha: priced.discountPoisha,
            discountName: priced.discountName || null,
            feePoisha: priced.feePoisha,
            vatPoisha: priced.vatPoisha,
            payablePoisha: priced.payablePoisha,
            updatedAt: now,
          },
        });

        if (updated.count !== 1) {
          throw new HttpError(409, "Hold state changed concurrently");
        }

        for (const bs of booking.seats) {
          await tx.bookingSeat.update({
            where: { id: bs.id },
            data: {
              netPoisha: priced.netPoishaBySeat[bs.seatId] ?? 0,
              taken: true,
              cancelled: false,
            },
          });

          await tx.ticket.create({
            data: {
              bookingSeatId: bs.id,
              code: generateTicketCode(),
            },
          });
        }

        return tx.booking.findUniqueOrThrow({
          where: { id: holdId },
          include: bookingDetailInclude,
        });
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );

    await publishSeatChange(paidBooking.eventId, {
      type: "paid",
      bookingId: paidBooking.id,
      seatIds: paidBooking.seats.map((s) => s.seatId),
    });

    return paidBooking;
  },

  getMyBookings: async (customerId: string) => {
    return prisma.booking.findMany({
      where: {
        customerId,
        status: {
          in: ["PAID", "REFUNDED", "REFUND_REQUIRED", "AMOUNT_MISMATCH"],
        },
      },
      include: bookingDetailInclude,
      orderBy: { createdAt: "desc" },
    });
  },

  getBookingById: async (customerId: string, bookingId: string) => {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customerId },
      include: bookingDetailInclude,
    });
    if (!booking) {
      throw new HttpError(404, "Booking not found");
    }
    return booking;
  },

  refundPreview: async (
    customerId: string,
    bookingId: string,
    seatIds: string[],
  ) => {
    const now = serverNow();
    const preview = await prisma.$transaction((tx) =>
      computeRefundPreview(tx, customerId, bookingId, seatIds, now),
    );
    return {
      bookingId: preview.bookingId,
      seatIds: preview.seatIds,
      refundPoisha: preview.refundPoisha,
      seats: preview.seats,
    };
  },

  refundConfirm: async (
    customerId: string,
    bookingId: string,
    seatIds: string[],
  ) => {
    const now = serverNow();

    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Booking" WHERE "id" = ${bookingId} FOR UPDATE`,
        );

        const preview = await computeRefundPreview(
          tx,
          customerId,
          bookingId,
          seatIds,
          now,
        );

        for (const seat of preview.seats) {
          const updatedSeat = await tx.bookingSeat.updateMany({
            where: { bookingId, seatId: seat.seatId, cancelled: false },
            data: {
              cancelled: true,
              taken: false,
              refundedPoisha: seat.refundPoisha,
            },
          });
          if (updatedSeat.count !== 1) {
            throw new HttpError(409, "Seat cannot be refunded twice");
          }
        }

        const remainingActive = await tx.bookingSeat.count({
          where: { bookingId, cancelled: false },
        });
        const nextStatus = remainingActive === 0 ? "REFUNDED" : "PAID";

        await tx.booking.update({
          where: { id: bookingId },
          data: { status: nextStatus, updatedAt: now },
        });

        return {
          eventId: preview.eventId,
          bookingId: preview.bookingId,
          seatIds: preview.seatIds,
          refundPoisha: preview.refundPoisha,
          seats: preview.seats,
          status: nextStatus,
        };
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );

    await publishSeatChange(result.eventId, {
      type: "refunded",
      bookingId: result.bookingId,
      seatIds: result.seatIds,
    });

    return {
      bookingId: result.bookingId,
      seatIds: result.seatIds,
      refundPoisha: result.refundPoisha,
      seats: result.seats,
      status: result.status,
    };
  },
};

export default BookingService;
