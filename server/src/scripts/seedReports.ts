import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";

const TOTAL_BOOKINGS = 200_000;
const USER_BATCH = 5_000;
const SEAT_BATCH = 5_000;
const BOOKING_BATCH = 3_000;

async function main() {
  console.time("Total seed time");
  const passwordHash = await bcrypt.hash("password123", 10);

  // 1. Organizer
  const organizer = await prisma.user.upsert({
    where: { email: "test@organizer.com" },
    update: {},
    create: {
      name: "Test Organizer",
      email: "test@organizer.com",
      passwordHash: passwordHash,
      role: "ORGANIZER",
    },
  });

  // 2. 200,000 Customers: test1@customer.com .. test200000@customer.com
  console.log("Seeding 200,000 customers...");
  const customerIds: string[] = new Array(TOTAL_BOOKINGS);

  for (let start = 1; start <= TOTAL_BOOKINGS; start += USER_BATCH) {
    const end = Math.min(start + USER_BATCH - 1, TOTAL_BOOKINGS);
    const batch: {
      id: string;
      name: string;
      email: string;
      passwordHash: string;
      role: "CUSTOMER";
    }[] = [];

    for (let x = start; x <= end; x++) {
      const id = randomUUID();
      customerIds[x - 1] = id;
      batch.push({
        id,
        name: `Test Customer ${x}`,
        email: `test${x}@customer.com`,
        passwordHash,
        role: "CUSTOMER",
      });
    }

    await prisma.user.createMany({ data: batch, skipDuplicates: true });
    if (end % 50_000 === 0 || end === TOTAL_BOOKINGS) {
      console.log(`  Customers: ${end}/${TOTAL_BOOKINGS}`);
    }
  }

  // Re-fetch customer IDs in order in case any already existed from an earlier run
  const existingCustomers = await prisma.user.findMany({
    where: { email: { startsWith: "test", endsWith: "@customer.com" } },
    select: { id: true, email: true },
  });
  const emailToId = new Map(existingCustomers.map((u) => [u.email, u.id]));
  for (let x = 1; x <= TOTAL_BOOKINGS; x++) {
    customerIds[x - 1] = emailToId.get(`test${x}@customer.com`)!;
  }

  // 3. Large Event (220,000 seats across 4 sections)
  console.log("Creating large test event & 220,000 seats...");
  const event = await prisma.event.create({
    data: {
      name: "Dhaka Mega Stadium Concert (200k Benchmark)",
      startsAt: new Date("2027-02-15T13:00:00.000Z"),
      holdMinutes: 8,
      maxSeats: 6,
      organizerId: organizer.id,
    },
  });

  const sectionSpecs = [
    { name: "VIP", pricePoisha: 350_000, rowCount: 50, seatsPerRow: 400 }, // 20,000
    { name: "GOLD", pricePoisha: 225_000, rowCount: 100, seatsPerRow: 500 }, // 50,000
    { name: "SILVER", pricePoisha: 127_500, rowCount: 100, seatsPerRow: 700 }, // 70,000
    { name: "GENERAL", pricePoisha: 80_000, rowCount: 100, seatsPerRow: 800 }, // 80,000
  ];

  const allSeats: { id: string; pricePoisha: number }[] = [];
  let globalRowIndex = 1;

  for (const spec of sectionSpecs) {
    const section = await prisma.section.create({
      data: {
        eventId: event.id,
        name: spec.name,
        pricePoisha: spec.pricePoisha,
      },
    });

    const rowInputs = Array.from({ length: spec.rowCount }, () => ({
      id: randomUUID(),
      sectionId: section.id,
      name: `R${globalRowIndex++}`,
    }));
    await prisma.row.createMany({ data: rowInputs });

    let seatBuffer: {
      id: string;
      eventId: string;
      rowId: string;
      number: number;
    }[] = [];

    for (const row of rowInputs) {
      for (let num = 1; num <= spec.seatsPerRow; num++) {
        const seatId = randomUUID();
        seatBuffer.push({
          id: seatId,
          eventId: event.id,
          rowId: row.id,
          number: num,
        });
        allSeats.push({ id: seatId, pricePoisha: spec.pricePoisha });

        if (seatBuffer.length >= SEAT_BATCH) {
          await prisma.seat.createMany({ data: seatBuffer });
          seatBuffer = [];
        }
      }
    }
    if (seatBuffer.length > 0) {
      await prisma.seat.createMany({ data: seatBuffer });
    }
  }
  console.log(`  Created ${allSeats.length} seats for event ${event.id}`);

  // 4. 200,000 Paid Bookings across 60 days in Asia/Dhaka (skipping days 10, 25, 40)
  console.log("Seeding 200,000 paid bookings...");
  const baseDhakaMidnightMs = new Date("2026-11-01T00:00:00+06:00").getTime();
  const zeroSaleDays = new Set([10, 25, 40]);
  const activeDays = Array.from({ length: 60 }, (_, i) => i).filter(
    (d) => !zeroSaleDays.has(d),
  );

  for (let start = 0; start < TOTAL_BOOKINGS; start += BOOKING_BATCH) {
    const end = Math.min(start + BOOKING_BATCH, TOTAL_BOOKINGS);
    const bookingsBatch: {
      id: string;
      eventId: string;
      customerId: string;
      status: "PAID";
      grossPoisha: number;
      earlyBirdPoisha: number;
      discountPoisha: number;
      feePoisha: number;
      vatPoisha: number;
      payablePoisha: number;
      createdAt: Date;
      updatedAt: Date;
    }[] = [];

    const bookingSeatsBatch: {
      id: string;
      bookingId: string;
      seatId: string;
      netPoisha: number;
      cancelled: boolean;
      taken: boolean;
      refundedPoisha: number;
    }[] = [];

    for (let i = start; i < end; i++) {
      const bookingId = randomUUID();
      const seat = allSeats[i];
      const dayOffset = activeDays[i % activeDays.length];
      const minuteOffset = i % 1440;
      const createdAt = new Date(
        baseDhakaMidnightMs + dayOffset * 86_400_000 + minuteOffset * 60_000,
      );

      const gross = seat.pricePoisha;
      const fee = Math.min(Math.max(Math.round(gross * 0.025), 4_000), 15_000);
      const vat = Math.round((gross + fee) * 0.05);
      const payable = Math.round((gross + fee + vat) / 100) * 100;

      // Mark every 100th booking as having a refunded extra seat for report testing
      const hasRefundedExtra =
        i % 100 === 0 && 200_000 + i / 100 < allSeats.length;

      bookingsBatch.push({
        id: bookingId,
        eventId: event.id,
        customerId: customerIds[i] as string,
        status: "PAID",
        grossPoisha: gross,
        earlyBirdPoisha: 0,
        discountPoisha: 0,
        feePoisha: fee,
        vatPoisha: vat,
        payablePoisha: payable,
        createdAt,
        updatedAt: createdAt,
      });

      bookingSeatsBatch.push({
        id: randomUUID(),
        bookingId,
        seatId: seat.id,
        netPoisha: gross,
        cancelled: false,
        taken: true,
        refundedPoisha: 0,
      });

      if (hasRefundedExtra) {
        const extraSeat = allSeats[200_000 + Math.floor(i / 100)];
        bookingSeatsBatch.push({
          id: randomUUID(),
          bookingId,
          seatId: extraSeat.id,
          netPoisha: extraSeat.pricePoisha,
          cancelled: true,
          taken: false,
          refundedPoisha: Math.round(extraSeat.pricePoisha * 0.9),
        });
      }
    }

    await prisma.booking.createMany({ data: bookingsBatch });
    await prisma.bookingSeat.createMany({ data: bookingSeatsBatch });

    if (end % 30_000 === 0 || end === TOTAL_BOOKINGS) {
      console.log(`  Bookings: ${end}/${TOTAL_BOOKINGS}`);
    }
  }

  console.log(`Done! Benchmark Event ID: ${event.id}`);
  console.timeEnd("Total seed time");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
