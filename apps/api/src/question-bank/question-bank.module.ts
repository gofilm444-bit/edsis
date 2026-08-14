import { Module } from "@nestjs/common";
import { PermissionGuard } from "../authorization/permission.guard";
import { TenantGuard } from "../authorization/tenant.guard";
import { AuditModule } from "../audit/audit.module";
import { DatabaseModule } from "../database/database.module";
import { QuestionBankController } from "./question-bank.controller";
import { QuestionBankService } from "./question-bank.service";

@Module({
  imports: [DatabaseModule, AuditModule],
  controllers: [QuestionBankController],
  providers: [QuestionBankService, TenantGuard, PermissionGuard],
  exports: [QuestionBankService]
})
export class QuestionBankModule {}
