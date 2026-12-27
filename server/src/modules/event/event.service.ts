import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../../lib/prisma.js";

import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/error.js";
import type { EventInput } from "./event.schema.js";
import type { AuthUser } from "../../middleware/auth.js";

const EventService = {
  createEvent: async (input: EventInput) => {
    const event = await prisma.event.create({
      data: input,
    });
    return event;
  },

  getEvents: async (user?: AuthUser) => {
    let organizerId: string | undefined;
    if (user?.role === "ORGANIZER") {
      organizerId = user.id;
    }

    const events = await prisma.event.findMany({
      ...(organizerId ? { where: { organizerId } } : {}),
      select: {
        id: true,
        name: true,
        startsAt: true,
        holdMinutes: true,
        maxSeats: true,
      },
      orderBy: { startsAt: "asc" },
    });
    return events;
  },
  getEventById: async (id: string, user?: AuthUser) => {
    let organizerId: string | undefined;
    if (user?.role === "ORGANIZER") {
      organizerId = user.id;
    }
    const event = await prisma.event.findUnique({
      where: { id, ...(organizerId ? { organizerId } : {}) },
    });
    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    return event;
  },
};

export default EventService;
