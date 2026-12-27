import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({ message: "Invalid request", details: error.flatten() });
    return;
  }
  if (error instanceof HttpError) {
    res
      .status(error.status)
      .json({ message: error.message, details: error.details });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
}
