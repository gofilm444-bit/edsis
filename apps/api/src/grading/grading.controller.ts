import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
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
import { GradeEssayAnswerDto } from "./dto/grading.dto";
import { GradingService } from "./grading.service";

@ApiTags("Grading")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant/grading")
export class GradingController {
  constructor(private readonly service: GradingService) {}

  @Get()
  @RequirePermissions("tenant.grading.view")
  async list(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query("search") search?: string,
    @Query("examId") examId?: string,
    @Query("gradingStatus") gradingStatus?: string
  ) {
    const result = await this.service.list({
      tenantId: request.tenant!.id,
      page,
      limit: Math.min(limit, 100),
      search,
      examId,
      gradingStatus
    });
    return {
      message: "Daftar penilaian berhasil diambil",
      data: result.items,
      meta: result.meta
    };
  }

  @Get("exams")
  @RequirePermissions("tenant.grading.view")
  async exams(@Req() request: AuthenticatedRequest) {
    return {
      message: "Daftar ujian penilaian berhasil diambil",
      data: await this.service.exams(request.tenant!.id)
    };
  }

  @Get(":attemptId")
  @RequirePermissions("tenant.grading.view")
  async detail(
    @Req() request: AuthenticatedRequest,
    @Param("attemptId") attemptId: string
  ) {
    return {
      message: "Detail penilaian berhasil diambil",
      data: await this.service.detail(request.tenant!.id, attemptId)
    };
  }

  @Patch(":attemptId/answers/:answerId")
  @RequirePermissions("tenant.grading.manage")
  async gradeEssay(
    @Req() request: AuthenticatedRequest,
    @Param("attemptId") attemptId: string,
    @Param("answerId") answerId: string,
    @Body() dto: GradeEssayAnswerDto
  ) {
    return {
      message: "Nilai esai berhasil disimpan",
      data: await this.service.gradeEssay(
        request.tenant!.id,
        request.user.sub,
        attemptId,
        answerId,
        dto
      )
    };
  }
}
