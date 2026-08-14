import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password minimal 8 karakter")
  .regex(/[a-z]/, "Password harus memiliki huruf kecil")
  .regex(/[A-Z]/, "Password harus memiliki huruf besar")
  .regex(/[0-9]/, "Password harus memiliki angka");

export const slugSchema = z
  .string()
  .min(3)
  .max(63)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Format slug tidak valid");

export const reservedSlugs = new Set([
  "www",
  "app",
  "api",
  "admin",
  "platform",
  "support",
  "help",
  "login",
  "register",
  "edsis"
]);
