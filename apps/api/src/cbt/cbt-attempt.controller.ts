import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@nestjs/passport";
import { PermissionGuard } from "../authorization/permission.guard";
import { RequirePermissions } from "../authorization/permissions.decorator";
import { TenantGuard } from "../authorization/tenant.guard";
import type { AuthenticatedRequest } from "../common/request.types";
import { CbtAttemptService } from "./cbt-attempt.service";
import { SaveCbtAnswerDto } from "./dto/cbt.dto";

@ApiTags("CBT Attempts")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), TenantGuard, PermissionGuard)
@Controller("tenant/cbt-attempts")
export class CbtAttemptController {
  constructor(private readonly service: CbtAttemptService) {}

  @Get("available")
  @RequirePermissions("tenant.cbt.take")
  async available(@Req() request: AuthenticatedRequest) {
    return {
      message: "Ujian CBT tersedia berhasil diambil",
      data: await this.service.available(request.tenant!.id, request.user.sub)
    };
  }

  @Get("mine")
  @RequirePermissions("tenant.cbt.result")
  async mine(@Req() request: AuthenticatedRequest) {
    return {
      message: "Riwayat attempt CBT berhasil diambil",
      data: await this.service.mine(request.tenant!.id, request.user.sub)
    };
  }

  @Post("exams/:examId/start")
  @RequirePermissions("tenant.cbt.take")
  async start(
    @Req() request: AuthenticatedRequest,
    @Param("examId") examId: string
  ) {
    return {
      message: "Attempt CBT berhasil dimulai",
      data: await this.service.start(request.tenant!.id, request.user.sub, examId)
    };
  }

  @Get(":attemptId")
  @RequirePermissions("tenant.cbt.take")
  async detail(
    @Req() request: AuthenticatedRequest,
    @Param("attemptId") attemptId: string
  ) {
    return {
      message: "Attempt CBT berhasil diambil",
      data: await this.service.detail(request.tenant!.id, request.user.sub, attemptId)
    };
  }

  @Patch(":attemptId/answers/:questionId")
  @RequirePermissions("tenant.cbt.take")
  async saveAnswer(
    @Req() request: AuthenticatedRequest,
    @Param("attemptId") attemptId: string,
    @Param("questionId") questionId: string,
    @Body() dto: SaveCbtAnswerDto
  ) {
    return {
      message: "Jawaban berhasil disimpan",
      data: await this.service.saveAnswer(
        request.tenant!.id,
        request.user.sub,
        attemptId,
        questionId,
        dto
      )
    };
  }

  @Post(":attemptId/submit")
  @RequirePermissions("tenant.cbt.take")
  async submit(
    @Req() request: AuthenticatedRequest,
    @Param("attemptId") attemptId: string
  ) {
    return {
      message: "Attempt CBT berhasil dikumpulkan",
      data: await this.service.submit(request.tenant!.id, request.user.sub, attemptId)
    };
  }
}
