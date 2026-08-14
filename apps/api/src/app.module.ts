import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AiGeneratorModule } from "./ai-generator/ai-generator.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { CbtModule } from "./cbt/cbt.module";
import { DatabaseModule } from "./database/database.module";
import { GradingModule } from "./grading/grading.module";
import { HealthModule } from "./health/health.module";
import { JobsModule } from "./jobs/jobs.module";
import { MailModule } from "./mail/mail.module";
import { ObservabilityModule } from "./observability/observability.module";
import { PlatformModule } from "./platform/platform.module";
import { PublicModule } from "./public/public.module";
import { QuestionBankModule } from "./question-bank/question-bank.module";
import { TenantModule } from "./tenant/tenant.module";
import { environmentSchema } from "./config/environment";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../../.env"],
      validate: (environment) => environmentSchema.parse(environment)
    }),
    ObservabilityModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    DatabaseModule,
    MailModule,
    JobsModule,
    AuditModule,
    AuthModule,
    HealthModule,
    PublicModule,
    PlatformModule,
    TenantModule,
    QuestionBankModule,
    CbtModule,
    GradingModule,
    AiGeneratorModule
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }]
})
export class AppModule {}
