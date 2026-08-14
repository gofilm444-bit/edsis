import { Module } from "@nestjs/common";
import { PermissionGuard } from "../authorization/permission.guard";
import { TenantGuard } from "../authorization/tenant.guard";
import { AuditModule } from "../audit/audit.module";
import { DatabaseModule } from "../database/database.module";
import { QuestionBankModule } from "../question-bank/question-bank.module";
import { AiGeneratorController } from "./ai-generator.controller";
import { AiGeneratorService } from "./ai-generator.service";
import { AiProviderService } from "./ai-provider.service";

@Module({
  imports: [DatabaseModule, AuditModule, QuestionBankModule],
  controllers: [AiGeneratorController],
  providers: [
    AiGeneratorService,
    AiProviderService,
    TenantGuard,
    PermissionGuard
  ]
})
export class AiGeneratorModule {}
