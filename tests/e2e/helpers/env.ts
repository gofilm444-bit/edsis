import { existsSync, readFileSync } from "fs";
import path from "path";

export function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;

  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    if (!/^[A-Z0-9_]+=/.test(line)) continue;
    const [key, ...valueParts] = line.split("=");
    if (key) process.env[key] ??= valueParts.join("=");
  }
}

export function superAdminCredentials() {
  loadEnvFile();
  return {
    email: process.env.E2E_SUPER_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL,
    password:
      process.env.E2E_SUPER_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD
  };
}

