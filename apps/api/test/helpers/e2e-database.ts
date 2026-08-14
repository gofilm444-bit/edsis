import { execFileSync } from "child_process";
import { randomUUID } from "crypto";
import { existsSync, readFileSync } from "fs";
import path from "path";
import * as argon2 from "argon2";
import { PrismaClient } from "@prisma/client";

const apiRoot = path.resolve(__dirname, "../..");
const workspaceRoot = path.resolve(apiRoot, "../..");
const schemaPath = path.join(apiRoot, "prisma", "schema.prisma");
const prismaCli = path.join(
  workspaceRoot,
  "node_modules",
  "prisma",
  "build",
  "index.js"
);

function loadRootEnv() {
  const envPath = path.join(workspaceRoot, ".env");
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    if (!/^[A-Z0-9_]+=/.test(line)) continue;
    const [key, ...valueParts] = line.split("=");
    if (key) process.env[key] ??= valueParts.join("=");
  }
}

function isolatedDatabaseUrl(schemaName: string) {
  loadRootEnv();
  const rawUrl =
    process.env.E2E_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgresql://edsis:edsis_dev@localhost:5432/edsis?schema=public";
  const url = new URL(rawUrl);
  url.searchParams.set("schema", schemaName);
  return url.toString();
}

function prepareEnvironment(databaseUrl: string) {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_HOST ??= "localhost";
  process.env.REDIS_PORT ??= "6379";
  process.env.JWT_ACCESS_SECRET =
    "e2e-access-secret-with-at-least-thirty-two-chars";
  process.env.JWT_REFRESH_SECRET =
    "e2e-refresh-secret-with-at-least-thirty-two-chars";
  process.env.JWT_ACCESS_EXPIRES_IN = "15m";
  process.env.JWT_REFRESH_EXPIRES_IN = "7d";
  process.env.COOKIE_SECRET =
    "e2e-cookie-secret-with-at-least-thirty-two-chars";
  process.env.APP_URL = "http://localhost:3000";
  process.env.API_URL = "http://localhost:4000";
  process.env.CORS_ORIGIN = "http://localhost:3000";
  process.env.MAIL_MODE = "console";
  process.env.MAIL_FROM = "EDSIS <noreply@edsis.local>";
}

export interface E2eDatabase {
  prisma: PrismaClient;
  schemaName: string;
  databaseUrl: string;
  cleanup: () => Promise<void>;
}

export async function setupE2eDatabase(): Promise<E2eDatabase> {
  const schemaName = `edsis_e2e_${randomUUID().replaceAll("-", "_")}`;
  const databaseUrl = isolatedDatabaseUrl(schemaName);
  prepareEnvironment(databaseUrl);

  execFileSync(process.execPath, [prismaCli, "db", "push", "--schema", schemaPath, "--skip-generate"], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "pipe"
  });

  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } }
  });
  await prisma.$connect();
  await seedE2eDatabase(prisma);

  return {
    prisma,
    schemaName,
    databaseUrl,
    cleanup: async () => {
      await prisma.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`
      );
      await prisma.$disconnect();
    }
  };
}

async function seedE2eDatabase(prisma: PrismaClient) {
  await prisma.user.create({
    data: {
      email: "e2e.admin@example.com",
      fullName: "Admin E2E",
      passwordHash: await argon2.hash("E2eAdmin123"),
      status: "ACTIVE"
    }
  });
}
