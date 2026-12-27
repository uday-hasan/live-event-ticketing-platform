import type { Request, Response } from "express";
import { eventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import EventService from "./event.service.js";

const EventController = {
  createEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    const input = eventSchema.parse({ ...req.body, organizerId: user?.id });
    const result = await EventService.createEvent(input);
    sendResponse(res, {
      statusCode: 201,
      message: "Event created successfully",
      data: result,
    });
  }),
  getEvents: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    const result = await EventService.getEvents(user);
    sendResponse(res, {
      statusCode: 200,
      message: "Events retrieved successfully",
      data: result,
    });
  }),
  getEventById: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    const { id } = req.params;
    const result = await EventService.getEventById(id as string, user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event retrieved successfully",
      data: result,
    });
  }),
};

export default EventController;
