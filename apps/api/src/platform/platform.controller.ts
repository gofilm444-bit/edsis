import {
  Controller,
  Body,
  DefaultValuePipe,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { TenantStatus } from "@prisma/client";
import { AuthGuard } from "@nestjs/passport";
import { PlatformGuard } from "../authorization/platform.guard";
import { RequirePermissions } from "../authorization/permissions.decorator";
import type { AuthenticatedRequest } from "../common/request.types";
import { PlatformService } from "./platform.service";
import { UpdatePlatformRolesDto } from "./dto/platform.dto";

@ApiTags("Platform")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), PlatformGuard)
@Controller("platform")
export class PlatformController {
  constructor(private readonly service: PlatformService) {}

  @Get("tenants")
  @RequirePermissions("platform.tenants.view")
  async list(
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("status", new ParseEnumPipe(TenantStatus, { optional: true })) status?: TenantStatus,
    @Query("institutionType") institutionType?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.list({
      page,
      limit: Math.min(limit, 100),
      search,
      status,
      institutionType,
      sortBy,
      sortOrder
    });
    return { message: "Daftar institusi berhasil diambil", data: result.items, meta: result.meta };
  }

  @Get("tenants/:id")
  @RequirePermissions("platform.tenants.view")
  async detail(@Param("id") id: string) {
    return { message: "Detail institusi berhasil diambil", data: await this.service.detail(id) };
  }

  @Patch("tenants/:id/activate")
  @RequirePermissions("platform.tenants.activate")
  async activate(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return {
      message: "Institusi berhasil diaktifkan",
      data: await this.service.setStatus(id, "ACTIVE", request.user.sub)
    };
  }

  @Patch("tenants/:id/reject")
  @RequirePermissions("platform.tenants.update")
  async reject(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return {
      message: "Institusi berhasil ditolak",
      data: await this.service.setStatus(id, "REJECTED", request.user.sub)
    };
  }

  @Patch("tenants/:id/suspend")
  @RequirePermissions("platform.tenants.suspend")
  async suspend(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return {
      message: "Institusi berhasil ditangguhkan",
      data: await this.service.setStatus(id, "SUSPENDED", request.user.sub)
    };
  }

  @Get("audit-logs")
  @RequirePermissions("platform.audit.view")
  async audit(
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("action") action?: string,
    @Query("entityType") entityType?: string,
    @Query("tenantId") tenantId?: string,
    @Query("actorUserId") actorUserId?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.auditLogs({
      page,
      limit: Math.min(limit, 100),
      search,
      action,
      entityType,
      tenantId,
      actorUserId,
      dateFrom,
      dateTo,
      sortOrder
    });
    return { message: "Audit log berhasil diambil", data: result.items, meta: result.meta };
  }

  @Get("roles")
  @RequirePermissions("platform.roles.manage")
  async roles() {
    return {
      message: "Role platform berhasil diambil",
      data: await this.service.platformRoles()
    };
  }

  @Get("users")
  @RequirePermissions("platform.roles.manage")
  async users(
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.platformUsers({
      page,
      limit: Math.min(limit, 100),
      search,
      sortOrder
    });
    return {
      message: "Pengguna platform berhasil diambil",
      data: result.items,
      meta: result.meta
    };
  }

  @Patch("users/:id/roles")
  @RequirePermissions("platform.roles.manage")
  async updateUserRoles(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: UpdatePlatformRolesDto
  ) {
    await this.service.updatePlatformUserRoles(
      request.user.sub,
      id,
      body.roleCodes
    );
    return { message: "Role platform pengguna berhasil diperbarui", data: null };
  }
}
