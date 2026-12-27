import { z } from "zod";

export const createBookingSchema = z.object({
  holdId: z.string().min(1, "holdId is required"),
  couponCode: z.string().trim().min(1).optional(),
});
