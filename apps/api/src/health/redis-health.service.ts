import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

@Injectable()
export class RedisHealthService {
  constructor(private readonly config: ConfigService) {}

  async ping() {
    const redis = new Redis({
      host: this.config.get<string>("REDIS_HOST", "localhost"),
      port: this.config.get<number>("REDIS_PORT", 6379),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false
    });
    try {
      await redis.connect();
      const response = await redis.ping();
      if (response !== "PONG") throw new Error("Redis ping failed");
    } finally {
      redis.disconnect();
    }
  }
}
