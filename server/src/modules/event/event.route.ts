import { Router } from "express";
import EventController from "./event.controller.js";
import auth from "../../middleware/auth.js";

const eventRoutes = Router();
eventRoutes.post("/", auth("ORGANIZER"), EventController.createEvent);
eventRoutes.get("/", auth("CUSTOMER", "ORGANIZER"), EventController.getEvents);
eventRoutes.get(
  "/:id",
  auth("CUSTOMER", "ORGANIZER"),
  EventController.getEventById,
);
export default eventRoutes;
