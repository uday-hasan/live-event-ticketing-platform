import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import PricingService from "../modules/pricing/pricing.service.js";

export const APPENDIX_EVENT_ID = "dhaka-winter-concert";
export const BENCHMARK_EVENT_ID = "dhaka-mega-benchmark";

async function seedAppendixEvent(passwordHash: string) {
  const seedDemo = process.env.SEED_DEMO !== "false";
  const seedBookings = process.env.SEED_BOOKINGS === "true";

  const organizer = await prisma.user.upsert({
    where: { email: "organizer@example.com" },
    update: {},
    create: {
      name: "Dhaka Concert Organizer",
      email: "organizer@example.com",
      passwordHash,
      role: "ORGANIZER",
    },
  });

  let customer1Id = "";
  if (seedDemo) {
    const customer1 = await prisma.user.upsert({
      where: { email: "customer@example.com" },
      update: {},
      create: {
        name: "Demo Customer",
        email: "customer@example.com",
        passwordHash,
        role: "CUSTOMER",
      },
    });
    customer1Id = customer1.id;

    await prisma.user.upsert({
      where: { email: "customer2@example.com" },
      update: {},
      create: {
        name: "Second Customer",
        email: "customer2@example.com",
        passwordHash,
        role: "CUSTOMER",
      },
    });
  }

  const alreadySeeded = await prisma.event.findUnique({
    where: { id: APPENDIX_EVENT_ID },
    select: { id: true },
  });
  if (alreadySeeded) {
    console.log("Appendix A event already seeded, skipping.");
    return;
  }

  const startsAt = new Date("2027-01-15T19:00:00+06:00");
  const event = await prisma.event.create({
    data: {
      id: APPENDIX_EVENT_ID,
      name: "Dhaka Winter Concert",
      startsAt,
      holdMinutes: 8,
      maxSeats: 6,
      organizerId: organizer.id,
    },
  });

  const promotions = [
    {
      eventId: event.id,
      name: "P1",
      percent: 12,
      cutoffAt: new Date("2027-01-01T00:00:00+06:00"),
      sectionNames: ["GOLD", "SILVER"],
      minSeats: 1,
    },
    {
      eventId: event.id,
      name: "P2",
      percent: 8,
      cutoffAt: startsAt,
      sectionNames: [],
      minSeats: 4,
    },
  ];
  await prisma.promotion.createMany({ data: promotions });

  const stage15 = await prisma.coupon.create({
    data: {
      eventId: event.id,
      code: "STAGE15",
      percent: 15,
      capPoisha: 60_000,
      thresholdPoisha: 500_000,
      cutoffAt: new Date("2027-01-10T00:00:00+06:00"),
    },
  });

  const feeRule = await prisma.feeRule.create({
    data: {
      eventId: event.id,
      percent: 2.5,
      minPoisha: 4_000,
      maxPoisha: 15_000,
    },
  });

  const vatRule = await prisma.vatRule.create({
    data: {
      eventId: event.id,
      percent: 5,
    },
  });

  await prisma.refundTier.createMany({
    data: [
      { eventId: event.id, hours: 72, percent: 90 },
      { eventId: event.id, hours: 24, percent: 50 },
    ],
  });

  const venueLayout = [
    { name: "VIP", pricePoisha: 350_000, rows: ["A", "B"], seatsPerRow: 10 },
    {
      name: "GOLD",
      pricePoisha: 225_000,
      rows: ["C", "D", "E", "F"],
      seatsPerRow: 12,
    },
    {
      name: "SILVER",
      pricePoisha: 127_500,
      rows: ["G", "H", "J", "K", "L", "M"],
      seatsPerRow: 15,
    },
  ];

  const seatLookup = new Map<
    string,
    {
      id: string;
      rowName: string;
      number: number;
      sectionName: string;
      pricePoisha: number;
    }
  >();

  for (const secSpec of venueLayout) {
    const section = await prisma.section.create({
      data: {
        eventId: event.id,
        name: secSpec.name,
        pricePoisha: secSpec.pricePoisha,
      },
    });

    for (const rowName of secSpec.rows) {
      const row = await prisma.row.create({
        data: { sectionId: section.id, name: rowName },
      });

      const seatRows = [];
      for (let num = 1; num <= secSpec.seatsPerRow; num++) {
        const seatId = `${rowName}-${num}`;
        seatRows.push({
          id: seatId,
          eventId: event.id,
          rowId: row.id,
          number: num,
        });
        seatLookup.set(seatId, {
          id: seatId,
          rowName,
          number: num,
          sectionName: secSpec.name,
          pricePoisha: secSpec.pricePoisha,
        });
      }
      await prisma.seat.createMany({ data: seatRows });
    }
  }

  if (seedBookings && customer1Id) {
    const seedBookingsSpec = [
      {
        id: "B1",
        time: new Date("2026-12-30T17:45:00Z"),
        seatIds: ["A-1", "A-2"],
        couponCode: undefined,
      },
      {
        id: "B2",
        time: new Date("2026-12-30T18:15:00Z"),
        seatIds: ["C-1", "C-2", "C-3", "C-4"],
        couponCode: "STAGE15",
      },
      {
        id: "B3",
        time: new Date("2026-12-31T17:59:59Z"),
        seatIds: ["G-1", "G-2", "G-3"],
        couponCode: "STAGE15",
      },
      {
        id: "B4",
        time: new Date("2026-12-31T18:00:00Z"),
        seatIds: ["G-4", "G-5", "G-6"],
        couponCode: "STAGE15",
      },
      {
        id: "B5",
        time: new Date("2027-01-09T18:00:00Z"),
        seatIds: ["D-5", "D-6", "D-7", "H-8"],
        couponCode: "STAGE15",
      },
      {
        id: "B6",
        time: new Date("2027-01-10T06:30:00Z"),
        seatIds: ["A-3", "A-4", "A-5", "A-6", "A-7", "A-8"],
        couponCode: undefined,
      },
    ];

    for (const spec of seedBookingsSpec) {
      const priceSeats = spec.seatIds.map((sid) => seatLookup.get(sid)!);

      const priced = PricingService.priceBooking(
        priceSeats,
        promotions,
        stage15,
        spec.time,
        {
          percent: feeRule.percent,
          minPoisha: feeRule.minPoisha,
          maxPoisha: feeRule.maxPoisha,
        },
        { percent: vatRule.percent },
        spec.couponCode,
      );

      await prisma.booking.create({
        data: {
          id: spec.id,
          eventId: event.id,
          customerId: customer1Id,
          status: "PAID",
          holdCreatedAt: spec.time,
          holdExpiresAt: new Date(spec.time.getTime() + 8 * 60_000),
          couponCode: spec.couponCode ?? null,
          grossPoisha: priced.grossPoisha,
          earlyBirdPoisha: priced.earlyBirdPoisha,
          discountPoisha: priced.discountPoisha,
          discountName: priced.discountName || null,
          feePoisha: priced.feePoisha,
          vatPoisha: priced.vatPoisha,
          payablePoisha: priced.payablePoisha,
          createdAt: spec.time,
          updatedAt: spec.time,
        },
      });

      for (const seatId of spec.seatIds) {
        const bs = await prisma.bookingSeat.create({
          data: {
            bookingId: spec.id,
            seatId,
            netPoisha: priced.netPoishaBySeat[seatId] ?? 0,
            taken: true,
            cancelled: false,
          },
        });

        await prisma.ticket.create({
          data: {
            bookingSeatId: bs.id,
            code: `TKT-${spec.id}-${seatId}`,
            createdAt: spec.time,
          },
        });
      }

      await prisma.payment.create({
        data: {
          bookingId: spec.id,
          paymentRef: `PAY-${spec.id}`,
          amountBdt: Math.round(priced.payablePoisha / 100),
          succeeded: true,
          createdAt: spec.time,
        },
      });
    }
  }

  console.log("Seeded Appendix A/B event.");
}

async function seed200kBenchmark(passwordHash: string) {
  const existing = await prisma.event.findUnique({
    where: { id: BENCHMARK_EVENT_ID },
    select: { id: true },
  });
  if (existing) {
    console.log("200k benchmark event already seeded, skipping.");
    return;
  }

  console.time("200k benchmark seed");

  const organizer = await prisma.user.upsert({
    where: { email: "test@organizer.com" },
    update: {},
    create: {
      name: "Test Organizer",
      email: "test@organizer.com",
      passwordHash,
      role: "ORGANIZER",
    },
  });

  // 1. 200,000 customers: test1@customer.com .. test200000@customer.com
  await prisma.$executeRaw`
    INSERT INTO "User" ("id", "email", "name", "passwordHash", "role", "createdAt")
    SELECT
      'bench-cust-' || g,
      'test' || g || '@customer.com',
      'Test Customer ' || g,
      ${passwordHash},
      'CUSTOMER'::"Role",
      NOW()
    FROM generate_series(1, 200000) AS g
    ON CONFLICT ("email") DO NOTHING
  `;

  // 2. Benchmark Event + Rules
  await prisma.event.create({
    data: {
      id: BENCHMARK_EVENT_ID,
      name: "Dhaka Mega Stadium Concert (200k Benchmark)",
      startsAt: new Date("2027-02-15T13:00:00.000Z"),
      holdMinutes: 8,
      maxSeats: 6,
      organizerId: organizer.id,
    },
  });

  await prisma.feeRule.create({
    data: {
      eventId: BENCHMARK_EVENT_ID,
      percent: 2.5,
      minPoisha: 4_000,
      maxPoisha: 15_000,
    },
  });
  await prisma.vatRule.create({
    data: { eventId: BENCHMARK_EVENT_ID, percent: 5 },
  });
  await prisma.refundTier.createMany({
    data: [
      { eventId: BENCHMARK_EVENT_ID, hours: 72, percent: 90 },
      { eventId: BENCHMARK_EVENT_ID, hours: 24, percent: 50 },
    ],
  });

  // 3. 4 Sections, 350 Rows, 220,000 Seats inside Postgres
  const sectionSpecs = [
    { name: "VIP", pricePoisha: 350_000, rowCount: 50, seatsPerRow: 400 },
    { name: "GOLD", pricePoisha: 225_000, rowCount: 100, seatsPerRow: 500 },
    { name: "SILVER", pricePoisha: 127_500, rowCount: 100, seatsPerRow: 700 },
    { name: "GENERAL", pricePoisha: 80_000, rowCount: 100, seatsPerRow: 800 },
  ];

  let rowCounter = 1;
  for (const spec of sectionSpecs) {
    const section = await prisma.section.create({
      data: {
        id: `bench-sec-${spec.name.toLowerCase()}`,
        eventId: BENCHMARK_EVENT_ID,
        name: spec.name,
        pricePoisha: spec.pricePoisha,
      },
    });

    const rowData = Array.from({ length: spec.rowCount }, () => {
      const idx = rowCounter++;
      return {
        id: `bench-row-${idx}`,
        sectionId: section.id,
        name: `R${idx}`,
      };
    });
    await prisma.row.createMany({ data: rowData });

    await prisma.$executeRaw`
      INSERT INTO "Seat" ("id", "eventId", "rowId", "number")
      SELECT
        r."id" || '-' || n,
        ${BENCHMARK_EVENT_ID},
        r."id",
        n
      FROM "Row" r
      CROSS JOIN generate_series(1, ${spec.seatsPerRow}) AS n
      WHERE r."sectionId" = ${section.id}
    `;
  }

  // 4. 200,000 Paid Bookings + 200,000 active BookingSeats + 2,000 refunded seats
  // Spread across 60 days from 2026-11-01 00:00 +06:00, leaving days 10, 25, 40 with 0 sales
  const baseDhakaMidnightUtc = new Date("2026-11-01T00:00:00+06:00");

  await prisma.$executeRaw`
    WITH ordered_seats AS (
      SELECT
        s."id" AS "seatId",
        sec."pricePoisha",
        ROW_NUMBER() OVER (ORDER BY sec."pricePoisha" DESC, s."id" ASC) AS rn
      FROM "Seat" s
      JOIN "Row" r ON r."id" = s."rowId"
      JOIN "Section" sec ON sec."id" = r."sectionId"
      WHERE s."eventId" = ${BENCHMARK_EVENT_ID}
    ),
    booking_calc AS (
      SELECT
        g,
        'bench-bk-' || g AS "bookingId",
        u."id" AS "customerId",
        os."seatId",
        os."pricePoisha" AS "gross",
        LEAST(GREATEST(ROUND(os."pricePoisha" * 0.025)::int, 4000), 15000) AS "fee",
        (
          ${baseDhakaMidnightUtc}::timestamp
          + (
              (
                ((g - 1) % 57)
                + CASE
                    WHEN ((g - 1) % 57) >= 38 THEN 3
                    WHEN ((g - 1) % 57) >= 24 THEN 2
                    WHEN ((g - 1) % 57) >= 10 THEN 1
                    ELSE 0
                  END
              ) * INTERVAL '1 day'
            )
          + ((g % 1440) * INTERVAL '1 minute')
        ) AS "createdAt"
      FROM generate_series(1, 200000) AS g
      JOIN "User" u ON u."email" = 'test' || g || '@customer.com'
      JOIN ordered_seats os ON os.rn = g
    ),
    ins_bookings AS (
      INSERT INTO "Booking" (
        "id", "eventId", "customerId", "status",
        "grossPoisha", "earlyBirdPoisha", "discountPoisha",
        "feePoisha", "vatPoisha", "payablePoisha",
        "createdAt", "updatedAt"
      )
      SELECT
        "bookingId",
        ${BENCHMARK_EVENT_ID},
        "customerId",
        'PAID'::"BookingStatus",
        "gross",
        0,
        0,
        "fee",
        ROUND(("gross" + "fee") * 0.05)::int,
        (ROUND(("gross" + "fee" + ROUND(("gross" + "fee") * 0.05)) / 100.0) * 100)::int,
        "createdAt",
        "createdAt"
      FROM booking_calc
    )
    INSERT INTO "BookingSeat" (
      "id", "bookingId", "seatId", "netPoisha", "cancelled", "taken", "refundedPoisha"
    )
    SELECT
      'bench-bs-' || g,
      "bookingId",
      "seatId",
      "gross",
      false,
      true,
      0
    FROM booking_calc
  `;

  // 2,000 refunded extra seats across every 100th booking
  await prisma.$executeRaw`
    WITH ordered_seats AS (
      SELECT
        s."id" AS "seatId",
        sec."pricePoisha",
        ROW_NUMBER() OVER (ORDER BY sec."pricePoisha" DESC, s."id" ASC) AS rn
      FROM "Seat" s
      JOIN "Row" r ON r."id" = s."rowId"
      JOIN "Section" sec ON sec."id" = r."sectionId"
      WHERE s."eventId" = ${BENCHMARK_EVENT_ID}
    )
    INSERT INTO "BookingSeat" (
      "id", "bookingId", "seatId", "netPoisha", "cancelled", "taken", "refundedPoisha"
    )
    SELECT
      'bench-bs-ref-' || k,
      'bench-bk-' || (k * 100),
      os."seatId",
      os."pricePoisha",
      true,
      false,
      ROUND(os."pricePoisha" * 0.9)::int
    FROM generate_series(1, 2000) AS k
    JOIN ordered_seats os ON os.rn = 200000 + k
  `;

  await prisma.$executeRawUnsafe(
    'ANALYZE "User", "Event", "Section", "Row", "Seat", "Booking", "BookingSeat"',
  );

  console.timeEnd("200k benchmark seed");
}

async function main() {
  const passwordHash = await bcrypt.hash(
    process.env.SEED_PASSWORD ?? "Password123!",
    10,
  );
  const benchPasswordHash = await bcrypt.hash("password123", 10);

  await seedAppendixEvent(passwordHash);
  await seed200kBenchmark(benchPasswordHash);

  // Fallback demo account check
  await prisma.user.upsert({
    where: { email: "test@organizer.com" },
    update: {},
    create: {
      id: randomUUID(),
      name: "Test Organizer",
      email: "test@organizer.com",
      passwordHash: benchPasswordHash,
      role: "ORGANIZER",
    },
  });
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
