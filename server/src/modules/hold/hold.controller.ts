import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import { checkoutHoldSchema, holdSchema } from "./hold.schema.js";
import HoldService from "./hold.service.js";

const HoldController = {
  createHold: catchAsync(async (req: Request, res: Response) => {
    const key = req.header("Idempotency-Key");
    if (!key) throw new HttpError(400, "Idempotency-Key is required");

    const input = holdSchema.parse(req.body);
    const result = await HoldService.createHold(
      req.user!.id,
      input.eventId,
      input.seatIds,
      key,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Seats held successfully",
      data: result,
    });
  }),

  getHold: catchAsync(async (req: Request, res: Response) => {
    const eventId =
      typeof req.query.eventId === "string" ? req.query.eventId : undefined;
    const result = await HoldService.getHold(req.user!.id, eventId);

    sendResponse(res, {
      statusCode: 200,
      message: "Active hold retrieved",
      data: result,
    });
  }),

  deleteHold: catchAsync(async (req: Request, res: Response) => {
    const result = await HoldService.deleteHold(
      req.user!.id,
      req.params.holdId as string,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Hold released successfully",
      data: result,
    });
  }),
  checkoutHold: catchAsync(async (req: Request, res: Response) => {
    const { couponCode } = checkoutHoldSchema.parse(req.body ?? {});
    const result = await HoldService.checkoutHold(
      req.user!.id,
      req.params.holdId as string,
      couponCode,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Hold price updated",
      data: result,
    });
  }),
};

export default HoldController;
