import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { publishSeatChange } from "../../lib/realtime.js";
import { HttpError } from "../../middleware/error.js";
import HoldService from "../hold/hold.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import PricingService from "../pricing/pricing.service.js";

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

function generateTicketCode(): string {
  return `TKT-${randomBytes(4).toString("hex").toUpperCase()}`;
}

const BookingService = {
  payHold: async (customerId: string, holdId: string, couponCode?: string) => {
    const now = new Date();

    // Lazily expire stale holds first so expired holds never stay stuck
    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now),
    );
    await HoldService.publishExpiredMap(expiredByEvent);

    const paidBooking = await prisma.$transaction(
      async (tx) => {
        // Lock the booking row to prevent concurrent pay/release races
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

        const promotions = await tx.promotion.findMany({
          where: { eventId: booking.eventId },
        });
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
          undefined,
          undefined,
          couponCode,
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
};

export default BookingService;
