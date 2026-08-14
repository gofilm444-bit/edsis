import { Module } from "@nestjs/common";
import { PermissionGuard } from "../authorization/permission.guard";
import { TenantGuard } from "../authorization/tenant.guard";
import { AuditModule } from "../audit/audit.module";
import { DatabaseModule } from "../database/database.module";
import { CbtAttemptController } from "./cbt-attempt.controller";
import { CbtAttemptService } from "./cbt-attempt.service";
import { CbtController } from "./cbt.controller";
import { CbtService } from "./cbt.service";

@Module({
  imports: [DatabaseModule, AuditModule],
  controllers: [CbtController, CbtAttemptController],
  providers: [CbtService, CbtAttemptService, TenantGuard, PermissionGuard],
  exports: [CbtService, CbtAttemptService]
})
export class CbtModule {}
