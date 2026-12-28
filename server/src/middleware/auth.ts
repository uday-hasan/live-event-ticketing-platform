import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "./error.js";
import { env } from "../config/env.js";

export type AuthUser = { id: string; role: "CUSTOMER" | "ORGANIZER" };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const auth = (...requiredRole: AuthUser["role"][]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.header("authorization");
    if (!header?.startsWith("Bearer "))
      throw new HttpError(401, "Missing bearer token");
    try {
      const payload = jwt.verify(header.slice(7), env.JWT_SECRET) as AuthUser;
      req.user = payload;
      if (requiredRole.length > 0 && !requiredRole.includes(payload.role))
        throw new HttpError(403, "Forbidden");
      next();
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(401, "Invalid or expired token");
    }
  };
};

export default auth;
