import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { MetricsController } from "./metrics.controller";
import { MetricsService } from "./metrics.service";
import { RequestLoggerMiddleware } from "./request-logger.middleware";

@Module({
  controllers: [MetricsController],
  providers: [MetricsService, RequestLoggerMiddleware],
  exports: [MetricsService]
})
export class ObservabilityModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes("*");
  }
}

