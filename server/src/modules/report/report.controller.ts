import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import {
  bookingReportQuerySchema,
  dailyReportQuerySchema,
  sectionReportQuerySchema,
} from "./report.schema.js";
import ReportService from "./report.service.js";

const ReportController = {
  getDailyRevenue: catchAsync(async (req: Request, res: Response) => {
    const query = dailyReportQuerySchema.parse(req.query);
    const data = await ReportService.getDailyRevenue(
      req.user!.id,
      req.params.eventId as string,
      query.from,
      query.to,
    );
    sendResponse(res, { statusCode: 200, message: "Daily report", data });
  }),

  getSectionOccupancy: catchAsync(async (req: Request, res: Response) => {
    const query = sectionReportQuerySchema.parse(req.query);
    const data = await ReportService.getSectionOccupancy(
      req.user!.id,
      req.params.eventId as string,
      query.from,
      query.to,
    );
    sendResponse(res, { statusCode: 200, message: "Section report", data });
  }),

  getBookingsList: catchAsync(async (req: Request, res: Response) => {
    const query = bookingReportQuerySchema.parse(req.query);
    const data = await ReportService.getBookingsList(
      req.user!.id,
      req.params.eventId as string,
      query as {
        from?: string;
        to?: string;
        status?: string;
        email?: string;
        page: number;
        limit: number;
      },
    );
    sendResponse(res, { statusCode: 200, message: "Bookings report", data });
  }),
};

export default ReportController;
