import { Injectable, Logger, NestMiddleware } from "@nestjs/common";
import { randomUUID } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { MetricsService } from "./metrics.service";

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger("HTTP");

  constructor(private readonly metrics: MetricsService) {}

  use(request: Request, response: Response, next: NextFunction) {
    const requestId = request.get("x-request-id") || randomUUID();
    response.setHeader("x-request-id", requestId);
    const start = process.hrtime.bigint();

    response.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      const route = this.routeLabel(request);
      this.metrics.observeHttpRequest({
        method: request.method,
        route,
        statusCode: response.statusCode,
        durationSeconds: durationMs / 1_000
      });

      if (this.isNoisyRoute(request.path)) return;
      this.logger.log(
        JSON.stringify({
          requestId,
          method: request.method,
          path: request.originalUrl,
          statusCode: response.statusCode,
          durationMs: Number(durationMs.toFixed(2)),
          userAgent: request.get("user-agent") ?? null,
          ip: request.ip
        })
      );
    });

    next();
  }

  private routeLabel(request: Request) {
    const routePath = request.route?.path;
    if (typeof routePath === "string") return routePath;
    return request.path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id");
  }

  private isNoisyRoute(path: string) {
    return path.endsWith("/health") || path.endsWith("/health/ready") || path.endsWith("/metrics");
  }
}

