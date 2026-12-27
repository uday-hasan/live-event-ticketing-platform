import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middleware/error.js";

const accountAttempts = new Map<string, { count: number; resetAt: number }>();

export function holdRateLimit(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const key = req.user!.id;
  const now = Date.now();
  const limit = Number(process.env.HOLD_RATE_LIMIT_MAX ?? 10);
  const windowMs = Number(process.env.HOLD_RATE_LIMIT_WINDOW_MS ?? 60_000);

  let entry = accountAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  accountAttempts.set(key, entry);

  if (entry.count > limit) {
    throw new HttpError(429, "Too many hold requests");
  }
  next();
}
