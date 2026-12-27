import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";

function dhakaRangeToUtc(from?: string, to?: string) {
  const startUtc = from ? new Date(`${from}T00:00:00+06:00`) : undefined;
  const endUtc = to
    ? new Date(new Date(`${to}T00:00:00+06:00`).getTime() + 86_400_000)
    : undefined;
  return { startUtc, endUtc };
}

async function assertEventOwner(eventId: string, organizerId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, organizerId: true },
  });
  if (!event || event.organizerId !== organizerId) {
    throw new HttpError(404, "Event not found");
  }
}

const ReportService = {
  getDailyRevenue: async (
    organizerId: string,
    eventId: string,
    from: string,
    to: string,
  ) => {
    await assertEventOwner(eventId, organizerId);
    const { startUtc, endUtc } = dhakaRangeToUtc(from, to);

    if (startUtc! > endUtc!) {
      throw new HttpError(400, "'from' date must be before or equal to 'to'");
    }

    const rows = await prisma.$queryRaw<
      Array<{
        date: string;
        bookingsCount: number;
        revenuePoisha: bigint;
      }>
    >(Prisma.sql`
      SELECT
        gs::date::text AS "date",
        COALESCE(agg."bookingsCount", 0)::int AS "bookingsCount",
        COALESCE(agg."revenuePoisha", 0)::bigint AS "revenuePoisha"
      FROM generate_series(${from}::date, ${to}::date, '1 day'::interval) AS gs
      LEFT JOIN (
        SELECT
          ((b."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka')::date AS "day",
          COUNT(*)::int AS "bookingsCount",
          SUM(b."payablePoisha")::bigint AS "revenuePoisha"
        FROM "Booking" b
        WHERE b."eventId" = ${eventId}
          AND b."status" = 'PAID'
          AND b."createdAt" >= ${startUtc}
          AND b."createdAt" < ${endUtc}
        GROUP BY 1
      ) agg ON agg."day" = gs::date
      ORDER BY gs::date ASC
    `);

    return rows.map((r) => ({
      date: r.date,
      bookingsCount: Number(r.bookingsCount),
      revenuePoisha: Number(r.revenuePoisha),
    }));
  },

  getSectionOccupancy: async (
    organizerId: string,
    eventId: string,
    from?: string,
    to?: string,
  ) => {
    await assertEventOwner(eventId, organizerId);
    const { startUtc, endUtc } = dhakaRangeToUtc(from, to);

    const rows = await prisma.$queryRaw<
      Array<{
        sectionId: string;
        name: string;
        pricePoisha: number;
        totalSeats: number;
        seatsSold: number;
        refundsPaidPoisha: bigint;
      }>
    >(Prisma.sql`
      WITH section_capacity AS (
        SELECT
          r."sectionId",
          COUNT(s."id")::int AS "totalSeats"
        FROM "Seat" s
        JOIN "Row" r ON r."id" = s."rowId"
        WHERE s."eventId" = ${eventId}
        GROUP BY r."sectionId"
      ),
      section_sales AS (
        SELECT
          r."sectionId",
          SUM(CASE WHEN bs."cancelled" = false THEN 1 ELSE 0 END)::int AS "seatsSold",
          COALESCE(SUM(bs."refundedPoisha"), 0)::bigint AS "refundsPaidPoisha"
        FROM "Booking" b
        JOIN "BookingSeat" bs ON bs."bookingId" = b."id"
        JOIN "Seat" s ON s."id" = bs."seatId"
        JOIN "Row" r ON r."id" = s."rowId"
        WHERE b."eventId" = ${eventId}
          AND b."status" IN ('PAID', 'REFUNDED')
          ${startUtc ? Prisma.sql`AND b."createdAt" >= ${startUtc}` : Prisma.empty}
          ${endUtc ? Prisma.sql`AND b."createdAt" < ${endUtc}` : Prisma.empty}
        GROUP BY r."sectionId"
      )
      SELECT
        sec."id" AS "sectionId",
        sec."name",
        sec."pricePoisha"::int AS "pricePoisha",
        COALESCE(cap."totalSeats", 0)::int AS "totalSeats",
        COALESCE(sal."seatsSold", 0)::int AS "seatsSold",
        COALESCE(sal."refundsPaidPoisha", 0)::bigint AS "refundsPaidPoisha"
      FROM "Section" sec
      LEFT JOIN section_capacity cap ON cap."sectionId" = sec."id"
      LEFT JOIN section_sales sal ON sal."sectionId" = sec."id"
      WHERE sec."eventId" = ${eventId}
      ORDER BY sec."pricePoisha" DESC
    `);

    const sections = rows.map((r) => {
      const totalSeats = Number(r.totalSeats);
      const seatsSold = Number(r.seatsSold);
      return {
        sectionId: r.sectionId,
        name: r.name,
        pricePoisha: Number(r.pricePoisha),
        totalSeats,
        seatsSold,
        occupancyPercent:
          totalSeats > 0
            ? Math.round((seatsSold / totalSeats) * 10_000) / 100
            : 0,
        refundsPaidPoisha: Number(r.refundsPaidPoisha),
      };
    });

    const totalSeats = sections.reduce((s, x) => s + x.totalSeats, 0);
    const totalSold = sections.reduce((s, x) => s + x.seatsSold, 0);
    const totalRefunds = sections.reduce((s, x) => s + x.refundsPaidPoisha, 0);

    return {
      sections,
      totals: {
        totalSeats,
        seatsSold: totalSold,
        occupancyPercent:
          totalSeats > 0
            ? Math.round((totalSold / totalSeats) * 10_000) / 100
            : 0,
        refundsPaidPoisha: totalRefunds,
      },
    };
  },

  getBookingsList: async (
    organizerId: string,
    eventId: string,
    query: {
      from?: string;
      to?: string;
      status?: string;
      email?: string;
      page: number;
      limit: number;
    },
  ) => {
    await assertEventOwner(eventId, organizerId);
    const { startUtc, endUtc } = dhakaRangeToUtc(query.from, query.to);
    const offset = (query.page - 1) * query.limit;
    const emailPattern = query.email ? `%${query.email}%` : null;

    const whereConditions = Prisma.sql`
      WHERE b."eventId" = ${eventId}
        ${query.status ? Prisma.sql`AND b."status" = ${query.status}::"BookingStatus"` : Prisma.empty}
        ${startUtc ? Prisma.sql`AND b."createdAt" >= ${startUtc}` : Prisma.empty}
        ${endUtc ? Prisma.sql`AND b."createdAt" < ${endUtc}` : Prisma.empty}
        ${emailPattern ? Prisma.sql`AND LOWER(u."email") LIKE LOWER(${emailPattern})` : Prisma.empty}
    `;

    const countRows = emailPattern
      ? await prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
          SELECT COUNT(*)::bigint AS "total"
          FROM "Booking" b
          JOIN "User" u ON u."id" = b."customerId"
          ${whereConditions}
        `)
      : await prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
          SELECT COUNT(*)::bigint AS "total"
          FROM "Booking" b
          ${whereConditions}
        `);

    const totalItems = Number(countRows[0]?.total ?? 0);

    const items = await prisma.$queryRaw<
      Array<{
        id: string;
        status: string;
        customerEmail: string;
        customerName: string;
        payablePoisha: number | null;
        seatCount: number;
        refundedPoisha: bigint;
        createdAt: Date;
      }>
    >(Prisma.sql`
      WITH page_bookings AS (
        SELECT
          b."id",
          b."status"::text AS "status",
          b."customerId",
          b."payablePoisha",
          b."createdAt"
        FROM "Booking" b
        ${emailPattern ? Prisma.sql`JOIN "User" u ON u."id" = b."customerId"` : Prisma.empty}
        ${whereConditions}
        ORDER BY b."createdAt" DESC, b."id" DESC
        LIMIT ${query.limit} OFFSET ${offset}
      )
      SELECT
        pb."id",
        pb."status",
        u."email" AS "customerEmail",
        u."name" AS "customerName",
        pb."payablePoisha"::int AS "payablePoisha",
        COUNT(bs."id")::int AS "seatCount",
        COALESCE(SUM(bs."refundedPoisha"), 0)::bigint AS "refundedPoisha",
        pb."createdAt"
      FROM page_bookings pb
      JOIN "User" u ON u."id" = pb."customerId"
      LEFT JOIN "BookingSeat" bs ON bs."bookingId" = pb."id"
      GROUP BY pb."id", pb."status", u."email", u."name", pb."payablePoisha", pb."createdAt"
      ORDER BY pb."createdAt" DESC, pb."id" DESC
    `);

    return {
      items: items.map((r) => ({
        ...r,
        payablePoisha: r.payablePoisha ?? 0,
        seatCount: Number(r.seatCount),
        refundedPoisha: Number(r.refundedPoisha),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
      },
    };
  },
};

export default ReportService;
