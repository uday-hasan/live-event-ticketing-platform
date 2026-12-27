import { z } from "zod";

const rowInputSchema = z.object({
  name: z.string().trim().min(1, "Row name is required").max(20),
  seats: z.number().int().min(1, "At least 1 seat per row").max(500),
});

const sectionInputSchema = z.object({
  name: z.string().trim().min(1, "Section name is required").max(50),
  pricePoisha: z.number().int().min(0, "Price must be 0 or greater"),
  rows: z.array(rowInputSchema).min(1, "Each section needs at least 1 row"),
});

const sectionsArraySchema = z
  .array(sectionInputSchema)
  .min(1, "At least 1 section is required")
  .superRefine((sections, ctx) => {
    const seenSections = new Map<string, string>();
    const seenRows = new Map<string, string>(); // rowKey -> first section name

    sections.forEach((section, sIdx) => {
      const secKey = section.name.trim().toLowerCase();
      if (seenSections.has(secKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section name "${section.name}"`,
          path: [sIdx, "name"],
        });
      } else {
        seenSections.set(secKey, section.name);
      }

      section.rows.forEach((row, rIdx) => {
        const rowKey = row.name.trim().toLowerCase();
        const usedInSection = seenRows.get(rowKey);

        if (usedInSection !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              usedInSection.toLowerCase() === secKey
                ? `Duplicate row name "${row.name}" in section "${section.name}"`
                : `Row name "${row.name}" is already used in section "${usedInSection}". Row names must be unique across the event.`,
            path: [sIdx, "rows", rIdx, "name"],
          });
        } else {
          seenRows.set(rowKey, section.name);
        }
      });
    });
  });

function normalizeStartField(val: unknown) {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    if (obj.startsAt === undefined && obj.start !== undefined) {
      return { ...obj, startsAt: obj.start };
    }
  }
  return val;
}

export const eventSchema = z.preprocess(
  normalizeStartField,
  z.object({
    name: z.string().trim().min(1).max(100),
    startsAt: z.coerce.date(),
    holdMinutes: z.number().int().positive(),
    maxSeats: z.number().int().positive(),
    organizerId: z.string().min(1),
    sections: sectionsArraySchema,
  }),
);

export const updateEventSchema = z.preprocess(
  normalizeStartField,
  z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      startsAt: z.coerce.date().optional(),
      holdMinutes: z.number().int().positive().optional(),
      maxSeats: z.number().int().positive().optional(),
      sections: sectionsArraySchema.optional(),
    })
    .refine((data) => Object.values(data).some((v) => v !== undefined), {
      message: "At least one field must be provided to update",
    }),
);

export type EventInput = z.infer<typeof eventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
