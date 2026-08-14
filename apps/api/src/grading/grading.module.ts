import { Module } from "@nestjs/common";
import { PermissionGuard } from "../authorization/permission.guard";
import { TenantGuard } from "../authorization/tenant.guard";
import { AuditModule } from "../audit/audit.module";
import { DatabaseModule } from "../database/database.module";
import { GradingController } from "./grading.controller";
import { GradingService } from "./grading.service";

@Module({
  imports: [DatabaseModule, AuditModule],
  controllers: [GradingController],
  providers: [GradingService, TenantGuard, PermissionGuard],
  exports: [GradingService]
})
export class GradingModule {}
