import { Injectable } from "@nestjs/common";
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry
} from "prom-client";

@Injectable()
export class MetricsService {
  private readonly registry = new Registry();
  private readonly httpRequestsTotal: Counter<string>;
  private readonly httpRequestDuration: Histogram<string>;

  constructor() {
    collectDefaultMetrics({ prefix: "edsis_", register: this.registry });
    this.httpRequestsTotal = new Counter({
      name: "edsis_http_requests_total",
      help: "Total HTTP requests handled by EDSIS API",
      labelNames: ["method", "route", "status_code"],
      registers: [this.registry]
    });
    this.httpRequestDuration = new Histogram({
      name: "edsis_http_request_duration_seconds",
      help: "HTTP request duration in seconds",
      labelNames: ["method", "route", "status_code"],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
      registers: [this.registry]
    });
  }

  observeHttpRequest(input: {
    method: string;
    route: string;
    statusCode: number;
    durationSeconds: number;
  }) {
    const labels = {
      method: input.method,
      route: input.route,
      status_code: String(input.statusCode)
    };
    this.httpRequestsTotal.inc(labels);
    this.httpRequestDuration.observe(labels, input.durationSeconds);
  }

  contentType() {
    return this.registry.contentType;
  }

  metrics() {
    return this.registry.metrics();
  }
}

