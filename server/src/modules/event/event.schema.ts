import { z } from "zod";

export const eventSchema = z.object({
  name: z.string().trim().min(1).max(100),
  startsAt: z.coerce.date(),
  holdMinutes: z.number().int().positive(),
  maxSeats: z.number().int().positive(),
  organizerId: z.string(),
});

export type EventInput = z.infer<typeof eventSchema>;
