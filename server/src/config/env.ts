import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";

const rootEnvPath = path.resolve(process.cwd(), "../.env");
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

import { z } from "zod";
const envSchema = z.object({
  PORT: z.string({ error: "PORT is required" }).transform(Number),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  POSTGRES_DB: z.string().min(1, "POSTGRES_DB is required"),
  POSTGRES_USER: z.string().min(1, "POSTGRES_USER is required"),
  POSTGRES_PASSWORD: z.string().min(1, "POSTGRES_PASSWORD is required"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  FIXED_CLOCK: z.string().optional(),
  HOLD_RATE_LIMIT_MAX: z
    .string()
    .transform((val) => Number(val))
    .optional(),
  HOLD_RATE_LIMIT_WINDOW_MS: z
    .string()
    .transform((val) => Number(val))
    .optional(),
  FAILED_SIGNIN_RATE_LIMIT_MAX: z
    .string()
    .transform((val) => Number(val))
    .optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("❌ Invalid environment variables:");

  for (const [key, errors] of Object.entries(
    parsedEnv.error.flatten().fieldErrors,
  )) {
    console.error(`  ${key}: ${errors?.join(", ")}`);
  }

  process.exit(1);
}

export const env = parsedEnv.data;
