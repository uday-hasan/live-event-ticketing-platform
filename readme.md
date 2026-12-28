# Live Event Ticketing Platform (Concert Seats)

A full-stack concert seat reservation and ticketing platform supporting concurrency-safe seat holds, data-driven integer-poisha pricing and refunds, real-time WebSocket seat maps, role-based access control, and sub-300 ms reporting on 200,000+ bookings.

---

## 1. Quick Start (One Command via Docker)

**Prerequisites:** Docker & Docker Compose. No manual `.env` creation is required.

```bash
docker compose up --build
```

Wait until `server` reports healthy (it automatically generates the Prisma client, runs database migrations, and seeds both the Appendix A/B concert and the 200,000-booking benchmark dataset idempotently in ~5–10 seconds).

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000/api/health
- **WebSocket:** ws://localhost:5000/ws
- **PostgreSQL (host port):** `localhost:5434` (`ticket` / `ticket` / DB: `ticket`)
- **Redis:** `localhost:6379`

### Seeded Accounts

| Role                | Email                                            | Password       | Purpose                                               |
| ------------------- | ------------------------------------------------ | -------------- | ----------------------------------------------------- |
| Organizer           | `organizer@example.com`                          | `Password123!` | Appendix A/B event (`Dhaka Winter Concert`)           |
| Customer            | `customer@example.com`                           | `Password123!` | Demo customer (has Appendix B bookings `B1`–`B6`)     |
| Customer 2          | `customer2@example.com`                          | `Password123!` | Second customer for concurrency / RBAC checks         |
| Benchmark Organizer | `test@organizer.com`                             | `password123`  | 200,000-booking benchmark event                       |
| Benchmark Customers | `test1@customer.com` … `test200000@customer.com` | `password123`  | 200,000 seeded customers for report search/pagination |

---

## 2. Local Development Setup (Without Docker for App)

1. Start Postgres (`5434`) and Redis (`6379`):
   ```bash
   docker compose up -d db redis
   ```
2. Configure `server/.env` (see `server/.env.example`):
   ```bash
   cd server
   npm install
   npm run db:generate
   npm run db:deploy
   npm run db:seed
   npm run dev
   ```
3. Start client (`client/vite.config.ts` proxies `/api` and `/ws` to `http://localhost:5000` with no client `.env` needed):
   ```bash
   cd client
   npm install
   npm run dev
   ```

---

## 3. Architecture Diagram

```text
+-----------------------------------+
|  React + Vite + Tailwind (Client) |
|  - Seat Map (WS + Snapshot sync)  |
|  - Checkout (Timer + Coupon)      |
|  - My Bookings (Cancel/Refund)    |
|  - Organizer Dashboard & Reports  |
+-----------------+-----------------+
                  | HTTP (/api) + WebSocket (/ws)
                  v
+-----------------------------------+       +-------------------------+
|   Express + ws Server (Node.js)   |<----->|   Redis (Pub/Sub)       |
|   - Auth & RBAC Middleware (JWT)  |       |   channel: event:<id>   |
|   - Hold Rate Limiter             |       +-------------------------+
|   - Event / Hold / Booking /      |
|     Pricing / Report Modules      |
+-----------------+-----------------+
                  | Prisma ORM + Raw SQL
                  v
+-----------------------------------+
|     PostgreSQL 16 (Database)      |
|  - Serializable Tx + FOR UPDATE   |
|  - Partial Unique Index (taken)   |
|  - Covering & GIN Trigram Indexes |
+-----------------------------------+
```

### Auth Choice & Browser Storage

- **Choice:** Stateless **JWT** (`Authorization: Bearer <token>` for REST and `?token=<jwt>` for WebSocket handshake). Chosen for simple cross-transport verification across REST routes and WebSocket upgrades without shared session stores.
- **Browser storage:** Stored in `localStorage` under the key `"concert-seats-auth"` via Zustand's `persist` middleware (`client/src/store/auth.ts`).

---

## 4. Database Schema, Constraints & Indexes

### Core Tables

- **`User`:** `id`, `email` (`@unique`), `name`, `passwordHash`, `role` (`CUSTOMER | ORGANIZER`), `createdAt`.
- **`Event`:** `id`, `name`, `startsAt`, `holdMinutes`, `maxSeats`, `organizerId`, `createdAt`.
- **`Section`:** `id`, `eventId`, `name`, `pricePoisha` (`@@unique([eventId, name])`).
- **`Row`:** `id`, `sectionId`, `name` (`@@unique([sectionId, name])`).
- **`Seat`:** `id`, `eventId`, `rowId`, `number` (`@@unique([rowId, number])`).
- **`Promotion`, `Coupon`, `FeeRule`, `VatRule`, `RefundTier`:** Data-driven pricing and refund rules per event stored in PostgreSQL (no hardcoded prices, sections, or thresholds in code/UI).
- **`Booking`:** `id`, `eventId`, `customerId`, `status` (`HELD | PAID | EXPIRED | CANCELLED | REFUND_REQUIRED | AMOUNT_MISMATCH | REFUNDED`), `holdExpiresAt`, `holdCreatedAt`, `idempotencyKey`, `couponCode`, integer-poisha totals (`grossPoisha`, `earlyBirdPoisha`, `discountPoisha`, `feePoisha`, `vatPoisha`, `payablePoisha`), `createdAt`, `updatedAt`.
- **`BookingSeat`:** `id`, `bookingId`, `seatId`, `netPoisha`, `cancelled`, `taken`, `refundedPoisha`.
- **`Ticket`:** `id`, `bookingSeatId` (`@unique`), `code` (`@unique`), `createdAt`.
- **`Payment` / `WebhookEvent`:** Schema models present for gateway payment records and webhook audit logging.

### Key Constraints & Indexes

- **`BookingSeat_active_seat_idx` (Partial Unique Index):** `CREATE UNIQUE INDEX "BookingSeat_active_seat_idx" ON "BookingSeat" ("seatId") WHERE "taken" = true;` — guarantees at the DB level that two active holds/bookings can never hold the same seat, while still permitting expired/cancelled `taken = false` history.
- **`@@unique([customerId, idempotencyKey])` on `Booking`:** Prevents duplicate holds on double-clicks or network retries.
- **`Booking_event_status_created_cover_idx`:** `("eventId", "status", "createdAt" DESC, "id" DESC) INCLUDE ("payablePoisha", "customerId")` — enables Index-Only Scans for daily revenue and booking list queries.
- **`BookingSeat_booking_cover_idx`:** `("bookingId", "cancelled") INCLUDE ("seatId", "netPoisha", "refundedPoisha")` — accelerates section occupancy and refund totals.
- **`Seat_event_row_idx`:** `("eventId", "rowId") INCLUDE ("id")` — accelerates section capacity aggregation.
- **`User_email_trgm_idx` (`pg_trgm` GIN):** `USING gin (LOWER("email") gin_trgm_ops)` — sub-10 ms substring email search across 200,000 customers.

---

## 5. Key Trade-offs

1. **Event-wide `FOR UPDATE` seat lock vs. row-level lock:** Locking all seats of an event (`ORDER BY "id" FOR UPDATE`) inside `Serializable` transactions guarantees zero deadlocks and protects cross-seat rules (lonely seat), at the cost of serializing concurrent holds for the same event.
2. **Partial unique index (`WHERE taken = true`) vs. plain `@unique(seatId)`:** Allows seats from expired holds and refunded tickets to be re-sold while preserving full booking history.
3. **Lazy hold expiration vs. background worker dependency:** Expiring holds (`holdExpiresAt <= now`) inside read/write transactions guarantees expired seats become available immediately even if a background worker is stopped.
4. **Direct one-click `Pay` (`POST /api/bookings`) vs. external gateway webhook:** Implemented direct server-side confirmation (`HELD -> PAID`) with full pricing and ticket creation so the end-to-end customer flow works before integrating the webhook gateway.
5. **JWT in `localStorage` vs. `HttpOnly` session cookies:** Simplifies WebSocket authentication (`?token=`) and local/Docker proxying, though `HttpOnly` cookies would be stronger against XSS in production.

---

## 6. What Is Unfinished

- **Part C (Fake Payment Gateway, HMAC Webhook & BullMQ Ticket Worker):** Bookings currently transition `HELD -> PAID` directly via `POST /api/bookings` instead of asynchronously through a signed `POST /webhooks/payment` endpoint and Redis BullMQ worker (`worker` service).
- **Automated Test Suite (`TC-01`–`TC-22`):** Manual verification was performed; automated parallel concurrency tests are not included.
- **Additional Written Docs:** `DECISIONS.md`, `ANSWERS.md`, `PERFORMANCE.md`, and `REVIEW.md` are not included in this submission.

---

## 7. Actual Hours Spent

| Phase                                                                                 | Hours      |
| ------------------------------------------------------------------------------------- | ---------- |
| Schema design, migrations, indexes & data-driven pricing/refund engine                | 5.5 h      |
| Seat holds, concurrency locking, idempotency, WebSocket realtime & RBAC               | 5.5 h      |
| Big-data 200k seeder & sub-300 ms report endpoints                                    | 4.0 h      |
| 4-screen React/Tailwind UI (Seat Map, Checkout, Bookings/Refund, Organizer Dashboard) | 6.0 h      |
| Docker Compose setup, debugging & documentation                                       | 2.0 h      |
| **Total**                                                                             | **23.0 h** |
