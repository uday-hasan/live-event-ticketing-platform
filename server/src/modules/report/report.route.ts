import { Router } from "express";
import auth from "../../middleware/auth.js";
import ReportController from "./report.controller.js";

const reportRoutes = Router();

reportRoutes.get(
  "/events/:eventId/daily",
  auth("ORGANIZER"),
  ReportController.getDailyRevenue,
);
reportRoutes.get(
  "/events/:eventId/sections",
  auth("ORGANIZER"),
  ReportController.getSectionOccupancy,
);
reportRoutes.get(
  "/events/:eventId/bookings",
  auth("ORGANIZER"),
  ReportController.getBookingsList,
);

export default reportRoutes;
