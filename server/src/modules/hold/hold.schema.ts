import { z } from "zod";

export const holdSchema = z.object({
  eventId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1),
});
export const checkoutHoldSchema = z.object({
  couponCode: z.string().trim().optional(),
});
