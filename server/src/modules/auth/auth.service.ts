import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../../lib/prisma.js";

import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/error.js";

const AuthService = {
  register: async (input: {
    name: string;
    email: string;
    password: string;
  }) => {
    const existing = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (existing) {
      throw new HttpError(409, "Email already registered");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: "CUSTOMER",
      },
    });

    return AuthService.signFor(user.id, "CUSTOMER", user.email, user.name);
  },

  login: async (input: { email: string; password: string }) => {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new HttpError(401, "Invalid email or password");
    }

    return AuthService.signFor(user.id, user.role, user.email, user.name);
  },

  signFor: (
    id: string,
    role: "CUSTOMER" | "ORGANIZER",
    email: string,
    name: string,
  ) => {
    const token = jwt.sign({ id, role }, env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: "7d",
    });

    return {
      token,
      user: { id, role, email, name },
    };
  },
};

export default AuthService;
