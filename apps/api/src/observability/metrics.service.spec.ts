import { MetricsService } from "./metrics.service";

describe("MetricsService", () => {
  it("mencatat metrik HTTP request", async () => {
    const service = new MetricsService();

    service.observeHttpRequest({
      method: "GET",
      route: "/api/v1/health",
      statusCode: 200,
      durationSeconds: 0.01
    });

    const metrics = await service.metrics();
    expect(metrics).toContain("edsis_http_requests_total");
    expect(metrics).toContain('method="GET"');
    expect(metrics).toContain('status_code="200"');
  });
});

