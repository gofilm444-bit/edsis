import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../database/prisma.service";
import { RedisHealthService } from "./redis-health.service";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisHealth: RedisHealthService
  ) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      message: "Layanan EDSIS berjalan",
      data: { status: "ok", timestamp: new Date().toISOString() }
    };
  }

  @Get("ready")
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      await this.redisHealth.ping();
      return {
        message: "EDSIS siap menerima trafik",
        data: {
          status: "ready",
          timestamp: new Date().toISOString(),
          checks: {
            database: "ok",
            redis: "ok"
          }
        }
      };
    } catch {
      throw new ServiceUnavailableException("Dependency EDSIS belum siap");
    }
  }
}
