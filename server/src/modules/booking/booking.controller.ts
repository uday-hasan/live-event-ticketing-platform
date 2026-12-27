import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { createBookingSchema } from "./booking.schema.js";
import BookingService from "./booking.service.js";

const BookingController = {
  createBooking: catchAsync(async (req: Request, res: Response) => {
    const input = createBookingSchema.parse(req.body);
    const result = await BookingService.payHold(
      req.user!.id,
      input.holdId,
      input.couponCode,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Booking confirmed and paid",
      data: result,
    });
  }),

  getMyBookings: catchAsync(async (req: Request, res: Response) => {
    const result = await BookingService.getMyBookings(req.user!.id);

    sendResponse(res, {
      statusCode: 200,
      message: "Bookings retrieved successfully",
      data: result,
    });
  }),

  getBookingById: catchAsync(async (req: Request, res: Response) => {
    const result = await BookingService.getBookingById(
      req.user!.id,
      req.params.bookingId as string,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Booking retrieved successfully",
      data: result,
    });
  }),
};

export default BookingController;
