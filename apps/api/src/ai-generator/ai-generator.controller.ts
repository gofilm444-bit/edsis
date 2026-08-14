import {
  Body,
  Controller,
  DefaultValuePipe,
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
import { AiGeneratorService } from "./ai-generator.service";
import {
  GenerateAiQuestionsDto,
  UpdateAiDraftDto
} from "./dto/ai-generator.dto";

@ApiTags("AI Generator")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant/ai-generator")
export class AiGeneratorController {
  constructor(private readonly service: AiGeneratorService) {}

  @Get()
  @RequirePermissions("tenant.ai.view")
  async list(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("status") status?: string
  ) {
    const result = await this.service.list({
      tenantId: request.tenant!.id,
      page,
      limit: Math.min(limit, 100),
      search,
      status
    });
    return {
      message: "Riwayat AI Generator berhasil diambil",
      data: result.items,
      meta: result.meta
    };
  }

  @Post("generate")
  @RequirePermissions("tenant.ai.generate")
  async generate(
    @Req() request: AuthenticatedRequest,
    @Body() dto: GenerateAiQuestionsDto
  ) {
    return {
      message: "Draf soal AI berhasil dibuat",
      data: await this.service.generate(request.tenant!.id, request.user.sub, dto)
    };
  }

  @Get(":id")
  @RequirePermissions("tenant.ai.view")
  async detail(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return {
      message: "Detail AI Generator berhasil diambil",
      data: await this.service.detail(request.tenant!.id, id)
    };
  }

  @Patch("drafts/:draftId")
  @RequirePermissions("tenant.ai.review")
  async updateDraft(
    @Req() request: AuthenticatedRequest,
    @Param("draftId") draftId: string,
    @Body() dto: UpdateAiDraftDto
  ) {
    return {
      message: "Draf soal AI berhasil diperbarui",
      data: await this.service.updateDraft(
        request.tenant!.id,
        request.user.sub,
        draftId,
        dto
      )
    };
  }

  @Post("drafts/:draftId/reject")
  @RequirePermissions("tenant.ai.review")
  async rejectDraft(
    @Req() request: AuthenticatedRequest,
    @Param("draftId") draftId: string
  ) {
    await this.service.rejectDraft(
      request.tenant!.id,
      request.user.sub,
      draftId
    );
    return { message: "Draf soal AI ditolak", data: null };
  }

  @Post("drafts/:draftId/import")
  @RequirePermissions("tenant.ai.import")
  async importDraft(
    @Req() request: AuthenticatedRequest,
    @Param("draftId") draftId: string
  ) {
    return {
      message: "Draf berhasil diimpor ke Bank Soal",
      data: await this.service.importDraft(
        request.tenant!.id,
        request.user.sub,
        draftId
      )
    };
  }
}
