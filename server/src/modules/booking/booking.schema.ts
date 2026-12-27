import { z } from "zod";

export const createBookingSchema = z.object({
  holdId: z.string().min(1, "holdId is required"),
  couponCode: z.string().trim().min(1).optional(),
});

export const refundSeatsSchema = z.object({
  seatIds: z.array(z.string().min(1)).min(1, "Select at least one seat"),
});
