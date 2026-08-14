import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@nestjs/passport";
import { PermissionGuard } from "../authorization/permission.guard";
import { RequirePermissions } from "../authorization/permissions.decorator";
import { TenantGuard } from "../authorization/tenant.guard";
import type { AuthenticatedRequest } from "../common/request.types";
import {
  CreateTenantUserDto,
  UpdateTenantProfileDto,
  UpdateTenantUserDto,
  UpdateUserRolesDto
} from "./dto/tenant.dto";
import { TenantService } from "./tenant.service";

@ApiTags("Tenant")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant")
export class TenantController {
  constructor(private readonly service: TenantService) {}

  @Get("dashboard")
  @RequirePermissions("tenant.dashboard.view")
  async dashboard(@Req() request: AuthenticatedRequest) {
    return {
      message: "Dashboard institusi berhasil diambil",
      data: await this.service.dashboard(
        request.tenant!.id,
        request.tenant!.roles,
        request.tenant!.isRolePreview
      )
    };
  }

  @Get("profile")
  @RequirePermissions("tenant.settings.view")
  async profile(@Req() request: AuthenticatedRequest) {
    return {
      message: "Profil institusi berhasil diambil",
      data: await this.service.profile(request.tenant!.id)
    };
  }

  @Patch("profile")
  @RequirePermissions("tenant.settings.update")
  async updateProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateTenantProfileDto
  ) {
    return {
      message: "Profil institusi berhasil diperbarui",
      data: await this.service.updateProfile(
        request.tenant!.id,
        request.user.sub,
        dto
      )
    };
  }

  @Get("users")
  @RequirePermissions("tenant.users.view")
  async users(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("roleCode") roleCode?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.users({
      tenantId: request.tenant!.id,
      page,
      limit: Math.min(limit, 100),
      search,
      status,
      roleCode,
      sortBy,
      sortOrder
    });
    return { message: "Daftar pengguna berhasil diambil", data: result.items, meta: result.meta };
  }

  @Post("users")
  @RequirePermissions("tenant.users.create")
  async createUser(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateTenantUserDto
  ) {
    return {
      message: "Pengguna berhasil ditambahkan",
      data: await this.service.createUser(request.tenant!.id, request.user.sub, dto)
    };
  }

  @Get("users/:id")
  @RequirePermissions("tenant.users.view")
  async user(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Detail pengguna berhasil diambil",
      data: await this.service.user(request.tenant!.id, id)
    };
  }

  @Patch("users/:id")
  @RequirePermissions("tenant.users.update")
  async updateUser(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateTenantUserDto
  ) {
    return {
      message: "Pengguna berhasil diperbarui",
      data: await this.service.updateUser(
        request.tenant!.id,
        request.user.sub,
        id,
        dto
      )
    };
  }

  @Delete("users/:id")
  @RequirePermissions("tenant.users.delete")
  async deleteUser(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    await this.service.deleteUser(request.tenant!.id, request.user.sub, id);
    return { message: "Pengguna berhasil dihapus dari institusi", data: null };
  }

  @Patch("users/:id/roles")
  @RequirePermissions("tenant.roles.manage")
  async updateRoles(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateUserRolesDto
  ) {
    await this.service.updateRoles(request.tenant!.id, request.user.sub, id, dto);
    return { message: "Role pengguna berhasil diperbarui", data: null };
  }

  @Get("roles")
  @RequirePermissions("tenant.roles.view")
  async roles(@Req() request: AuthenticatedRequest) {
    return {
      message: "Daftar role berhasil diambil",
      data: await this.service.roles(request.tenant!.id)
    };
  }

  @Get("permissions")
  @RequirePermissions("tenant.roles.view")
  async permissions() {
    return {
      message: "Daftar permission berhasil diambil",
      data: await this.service.permissions()
    };
  }

  @Get("audit-logs")
  @RequirePermissions("tenant.settings.view")
  async audit(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("action") action?: string,
    @Query("entityType") entityType?: string,
    @Query("actorUserId") actorUserId?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.auditLogs({
      tenantId: request.tenant!.id,
      page,
      limit: Math.min(limit, 100),
      search,
      action,
      entityType,
      actorUserId,
      dateFrom,
      dateTo,
      sortOrder
    });
    return { message: "Audit log berhasil diambil", data: result.items, meta: result.meta };
  }
}
