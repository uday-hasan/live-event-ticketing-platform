import { z } from "zod";

const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dailyReportQuerySchema = z.object({
  from: z.string().regex(dateOnlyRegex, "from must be YYYY-MM-DD"),
  to: z.string().regex(dateOnlyRegex, "to must be YYYY-MM-DD"),
});

export const sectionReportQuerySchema = z.object({
  from: z.string().regex(dateOnlyRegex).optional(),
  to: z.string().regex(dateOnlyRegex).optional(),
});

export const bookingReportQuerySchema = z.object({
  from: z.string().regex(dateOnlyRegex).optional(),
  to: z.string().regex(dateOnlyRegex).optional(),
  status: z
    .enum([
      "HELD",
      "PAID",
      "EXPIRED",
      "CANCELLED",
      "REFUND_REQUIRED",
      "AMOUNT_MISMATCH",
      "REFUNDED",
    ])
    .optional(),
  email: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
