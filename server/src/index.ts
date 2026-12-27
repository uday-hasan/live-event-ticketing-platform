import express, { type Application } from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.js";
import authRoutes from "./modules/auth/auth.route.js";
import auth from "./middleware/auth.js";
import eventRoutes from "./modules/event/event.route.js";
import holdRoutes from "./modules/hold/hold.route.js";
import bookingRoutes from "./modules/booking/booking.route.js";
import reportRoutes from "./modules/report/report.route.js";
import { serverNow } from "./lib/clock.js";

const app: Application = express();

app.use(express.json());
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, serverTime: serverNow().toISOString() }),
);

app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/holds", holdRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reports", reportRoutes);
app.use(errorHandler);

export default app;
