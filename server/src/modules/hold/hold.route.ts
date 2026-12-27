import { Router } from "express";
import auth from "../../middleware/auth.js";
import HoldController from "./hold.controller.js";
import { holdRateLimit } from "./hold.rateLimit.js";

const holdRoutes = Router();

holdRoutes.post(
  "/",
  auth("CUSTOMER"),
  holdRateLimit,
  HoldController.createHold,
);
holdRoutes.get("/current", auth("CUSTOMER"), HoldController.getHold);
holdRoutes.delete("/:holdId", auth("CUSTOMER"), HoldController.deleteHold);
holdRoutes.post(
  "/:holdId/checkout",
  auth("CUSTOMER"),
  HoldController.checkoutHold,
);
export default holdRoutes;
