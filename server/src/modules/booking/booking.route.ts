import { Router } from "express";
import auth from "../../middleware/auth.js";
import BookingController from "./booking.controller.js";

const bookingRoutes = Router();

bookingRoutes.post("/", auth("CUSTOMER"), BookingController.createBooking);
bookingRoutes.get("/", auth("CUSTOMER"), BookingController.getMyBookings);
bookingRoutes.get(
  "/:bookingId",
  auth("CUSTOMER"),
  BookingController.getBookingById,
);

bookingRoutes.post(
  "/:bookingId/refund/preview",
  auth("CUSTOMER"),
  BookingController.refundPreview,
);
bookingRoutes.post(
  "/:bookingId/refund",
  auth("CUSTOMER"),
  BookingController.refundConfirm,
);
export default bookingRoutes;
