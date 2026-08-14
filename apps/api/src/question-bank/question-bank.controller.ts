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
  CreateQuestionBankItemDto,
  UpdateQuestionBankItemDto
} from "./dto/question-bank.dto";
import { QuestionBankService } from "./question-bank.service";

@ApiTags("Question Bank")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant/question-bank")
export class QuestionBankController {
  constructor(private readonly service: QuestionBankService) {}

  @Get()
  @RequirePermissions("tenant.questions.view")
  async list(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("subject") subject?: string,
    @Query("type") type?: string,
    @Query("difficulty") difficulty?: string,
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
      type,
      difficulty,
      status,
      sortBy,
      sortOrder
    });
    return { message: "Bank soal berhasil diambil", data: result.items, meta: result.meta };
  }

  @Post()
  @RequirePermissions("tenant.questions.create")
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateQuestionBankItemDto
  ) {
    return {
      message: "Soal berhasil ditambahkan",
      data: await this.service.create(request.tenant!.id, request.user.sub, dto)
    };
  }

  @Get(":id")
  @RequirePermissions("tenant.questions.view")
  async detail(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Detail soal berhasil diambil",
      data: await this.service.detail(request.tenant!.id, id)
    };
  }

  @Patch(":id")
  @RequirePermissions("tenant.questions.update")
  async update(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateQuestionBankItemDto
  ) {
    return {
      message: "Soal berhasil diperbarui",
      data: await this.service.update(request.tenant!.id, request.user.sub, id, dto)
    };
  }

  @Post(":id/publish")
  @RequirePermissions("tenant.questions.publish")
  async publish(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Soal berhasil dipublikasikan",
      data: await this.service.publish(request.tenant!.id, request.user.sub, id)
    };
  }

  @Delete(":id")
  @RequirePermissions("tenant.questions.delete")
  async delete(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    await this.service.delete(request.tenant!.id, request.user.sub, id);
    return { message: "Soal berhasil diarsipkan", data: null };
  }
}
