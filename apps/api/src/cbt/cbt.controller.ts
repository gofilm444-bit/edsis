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
import { CbtService } from "./cbt.service";
import {
  CreateCbtExamDto,
  SetCbtExamQuestionsDto,
  UpdateCbtExamDto
} from "./dto/cbt.dto";

@ApiTags("CBT")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant/cbt")
export class CbtController {
  constructor(private readonly service: CbtService) {}

  @Get()
  @RequirePermissions("tenant.cbt.view")
  async list(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("subject") subject?: string,
    @Query("status") status?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    const result = await this.service.list({
      tenantId: request.tenant!.id,
      page,
      limit: Math.min(limit, 100),
      search,
      subject,
      status,
      sortBy,
      sortOrder
    });
    return { message: "Daftar ujian CBT berhasil diambil", data: result.items, meta: result.meta };
  }

  @Post()
  @RequirePermissions("tenant.cbt.create")
  async create(@Req() request: AuthenticatedRequest, @Body() dto: CreateCbtExamDto) {
    return {
      message: "Ujian CBT berhasil dibuat",
      data: await this.service.create(request.tenant!.id, request.user.sub, dto)
    };
  }

  @Get(":id")
  @RequirePermissions("tenant.cbt.view")
  async detail(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Detail ujian CBT berhasil diambil",
      data: await this.service.detail(request.tenant!.id, id)
    };
  }

  @Patch(":id")
  @RequirePermissions("tenant.cbt.update")
  async update(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateCbtExamDto
  ) {
    return {
      message: "Ujian CBT berhasil diperbarui",
      data: await this.service.update(request.tenant!.id, request.user.sub, id, dto)
    };
  }

  @Patch(":id/questions")
  @RequirePermissions("tenant.cbt.update")
  async setQuestions(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: SetCbtExamQuestionsDto
  ) {
    return {
      message: "Soal ujian CBT berhasil diperbarui",
      data: await this.service.setQuestions(request.tenant!.id, request.user.sub, id, dto)
    };
  }

  @Post(":id/publish")
  @RequirePermissions("tenant.cbt.publish")
  async publish(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Ujian CBT berhasil dipublikasikan",
      data: await this.service.publish(request.tenant!.id, request.user.sub, id)
    };
  }

  @Delete(":id")
  @RequirePermissions("tenant.cbt.delete")
  async archive(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    await this.service.archive(request.tenant!.id, request.user.sub, id);
    return { message: "Ujian CBT berhasil diarsipkan", data: null };
  }
}
