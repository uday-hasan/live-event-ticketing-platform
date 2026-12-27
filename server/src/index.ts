import express, { type Application } from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.js";
import authRoutes from "./modules/auth/auth.route.js";
import auth from "./middleware/auth.js";

const app: Application = express();

app.use(express.json());
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, serverTime: new Date().toISOString() }),
);

app.use("/api/auth", authRoutes);

app.use(errorHandler);

export default app;
