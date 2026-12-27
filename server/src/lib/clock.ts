import { env } from "../config/env.js";

export function serverNow(): Date {
  if (env.FIXED_CLOCK) return new Date(env.FIXED_CLOCK);
  return new Date();
}
