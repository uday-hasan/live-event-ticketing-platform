import type { Request, Response } from "express";
import { eventSchema, updateEventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import EventService from "./event.service.js";

const EventController = {
  createEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const input = eventSchema.parse({ ...req.body, organizerId: user.id });
    const result = await EventService.createEvent(input);

    sendResponse(res, {
      statusCode: 201,
      message: "Event created successfully",
      data: result,
    });
  }),

  updateEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const { id } = req.params;
    const input = updateEventSchema.parse(req.body);
    const result = await EventService.updateEvent(id as string, user.id, input);

    sendResponse(res, {
      statusCode: 200,
      message: "Event updated successfully",
      data: result,
    });
  }),

  getEvents: catchAsync(async (req: Request, res: Response) => {
    const result = await EventService.getEvents(req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Events retrieved successfully",
      data: result,
    });
  }),

  getEventById: catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await EventService.getEventById(id as string, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event retrieved successfully",
      data: result,
    });
  }),

  getEventSeats: catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await EventService.getEventSeats(id as string, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event seats retrieved successfully",
      data: result,
    });
  }),

  streamEventSeats: catchAsync(async (req: Request, res: Response) => {
    const eventId = req.params.id as string;
    const rawToken =
      req.header("authorization")?.replace(/^Bearer\s+/i, "") ||
      (typeof req.query.token === "string" ? req.query.token : undefined);

    await EventService.verifyStreamAccess(eventId, rawToken);
    await EventService.subscribeSeatStream(eventId, req, res);
  }),
};

export default EventController;
