import { Redis } from "ioredis";
import { env } from "../config/env.js";

export function createRealtimeRedis() {
  return new Redis(env.REDIS_URL ?? "redis://redis:6379", {
    maxRetriesPerRequest: null,
  });
}
