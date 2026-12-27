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
eventRoutes.patch("/:id", auth("ORGANIZER"), EventController.updateEvent);
eventRoutes.put("/:id", auth("ORGANIZER"), EventController.updateEvent);
eventRoutes.get(
  "/:id/seats",
  auth("CUSTOMER", "ORGANIZER"),
  EventController.getEventSeats,
);
eventRoutes.get("/:id/stream", EventController.streamEventSeats);

export default eventRoutes;
