import type { Request, Response } from "express";
import { loginSchema, registerSchema } from "./auth.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import AuthService from "./auth.service.js";

const AuthController = {
  login: catchAsync(async (req: Request, res: Response) => {
    const input = loginSchema.parse(req.body);
    const result = await AuthService.login(input);
    sendResponse(res, {
      statusCode: 200,
      message: "User logged in successfully",
      data: result,
    });
  }),
  register: catchAsync(async (req: Request, res: Response) => {
    const input = registerSchema.parse(req.body);
    const result = await AuthService.register(input);
    sendResponse(res, {
      statusCode: 201,
      message: "User registered successfully",
      data: result,
    });
  }),
};

export default AuthController;
