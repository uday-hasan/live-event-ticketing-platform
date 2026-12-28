import { env } from "../config/env.js";

let overrideNow: Date | null = null;

export function setClock(date: Date | string | null) {
  overrideNow = date === null ? null : new Date(date);
}

export function resetClock() {
  overrideNow = null;
}

export function serverNow(): Date {
  if (overrideNow) return new Date(overrideNow.getTime());
  if (env.FIXED_CLOCK) return new Date(env.FIXED_CLOCK);
  return new Date();
}
