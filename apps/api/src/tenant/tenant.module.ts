import { Module } from "@nestjs/common";
import { PermissionGuard } from "../authorization/permission.guard";
import { TenantGuard } from "../authorization/tenant.guard";
import { TenantController } from "./tenant.controller";
import { TenantService } from "./tenant.service";

@Module({
  controllers: [TenantController],
  providers: [TenantService, TenantGuard, PermissionGuard]
})
export class TenantModule {}
