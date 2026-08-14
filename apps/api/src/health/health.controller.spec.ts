import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("mengembalikan status ok ketika database dapat dijangkau", async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]) };
    const redis = { ping: jest.fn().mockResolvedValue(undefined) };
    const result = await new HealthController(prisma as never, redis as never).check();
    expect(result.data.status).toBe("ok");
  });

  it("mengembalikan ready ketika database dan Redis dapat dijangkau", async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]) };
    const redis = { ping: jest.fn().mockResolvedValue(undefined) };
    const result = await new HealthController(prisma as never, redis as never).ready();
    expect(result.data.status).toBe("ready");
    expect(result.data.checks).toEqual({ database: "ok", redis: "ok" });
  });
});
