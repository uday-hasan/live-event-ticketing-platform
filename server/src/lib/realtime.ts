import { Redis } from "ioredis";
import { env } from "../config/env.js";

const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const sequences = new Map<string, number>();

const publisher = new Redis(redisUrl, { maxRetriesPerRequest: null });
publisher.on("error", (err) => {
  console.error("Redis publisher error:", err.message);
});

export async function publishSeatChange(
  eventId: string,
  payload: Record<string, unknown>,
) {
  const sequence = (sequences.get(eventId) ?? 0) + 1;
  sequences.set(eventId, sequence);

  try {
    await publisher.publish(
      `event:${eventId}`,
      JSON.stringify({ eventId, sequence, ...payload }),
    );
  } catch (err) {
    console.error("Failed to publish seat change:", err);
  }
}

export function createRealtimeRedis() {
  return new Redis(env.REDIS_URL ?? "redis://redis:6379", {
    maxRetriesPerRequest: null,
  });
}
