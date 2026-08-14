import { z } from "zod";

export const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  COOKIE_SECRET: z.string().min(32),
  APP_URL: z.url(),
  API_URL: z.url(),
  CORS_ORIGIN: z.url(),
  SUPER_ADMIN_EMAIL: z.email().optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(8).optional(),
  MAIL_MODE: z.enum(["console", "smtp"]).default("console"),
  MAIL_FROM: z.string().min(3).default("EDSIS <noreply@edsis.local>"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  AI_MODE: z.enum(["mock", "openai-compatible"]).default("mock"),
  AI_BASE_URL: z.url().default("https://api.openai.com/v1"),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().min(1).default("mock-education-generator")
}).superRefine((environment, context) => {
  if (environment.NODE_ENV === "production" && environment.MAIL_MODE !== "smtp") {
    context.addIssue({
      code: "custom",
      path: ["MAIL_MODE"],
      message: "Production wajib menggunakan MAIL_MODE=smtp"
    });
  }
  if (environment.MAIL_MODE === "smtp" && !environment.SMTP_HOST) {
    context.addIssue({
      code: "custom",
      path: ["SMTP_HOST"],
      message: "SMTP_HOST wajib diisi saat MAIL_MODE=smtp"
    });
  }
  if (environment.AI_MODE === "openai-compatible" && !environment.AI_API_KEY) {
    context.addIssue({
      code: "custom",
      path: ["AI_API_KEY"],
      message: "AI_API_KEY wajib diisi saat AI_MODE=openai-compatible"
    });
  }
});
