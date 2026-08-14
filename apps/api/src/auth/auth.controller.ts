import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../common/request.types";
import { AuthGuard } from "@nestjs/passport";
import { AuthService } from "./auth.service";
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshDto,
  ResetPasswordDto,
  UpdateProfileDto
} from "./dto/auth.dto";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/v1/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    const result = await this.auth.login(dto, {
      ipAddress: request.ip,
      userAgent: request.get("user-agent")
    });
    response.cookie("edsis_refresh", result.refreshToken, cookieOptions);
    return {
      message: "Login berhasil",
      data: { user: result.user, accessToken: result.accessToken }
    };
  }

  @Post("refresh")
  @HttpCode(200)
  async refresh(
    @Body() dto: RefreshDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    const token = request.cookies?.edsis_refresh ?? dto.refreshToken;
    const result = await this.auth.refresh(token);
    response.cookie("edsis_refresh", result.refreshToken, cookieOptions);
    return { message: "Sesi diperbarui", data: { accessToken: result.accessToken } };
  }

  @Post("logout")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response
  ) {
    await this.auth.logout(request.user.sub, request.user.sessionId);
    response.clearCookie("edsis_refresh", cookieOptions);
    return { message: "Logout berhasil", data: null };
  }

  @Get("me")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async me(@Req() request: AuthenticatedRequest) {
    return { message: "Profil berhasil diambil", data: await this.auth.me(request.user.sub) };
  }

  @Patch("me")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto
  ) {
    return {
      message: "Profil berhasil diperbarui",
      data: await this.auth.updateProfile(request.user.sub, dto)
    };
  }

  @Get("sessions")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async sessions(@Req() request: AuthenticatedRequest) {
    return {
      message: "Daftar sesi berhasil diambil",
      data: await this.auth.sessions(request.user.sub, request.user.sessionId)
    };
  }

  @Delete("sessions/:id")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async revokeSession(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string
  ) {
    await this.auth.revokeSession(request.user.sub, id);
    return { message: "Sesi berhasil dicabut", data: null };
  }

  @Get("login-history")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async loginHistory(
    @Req() request: AuthenticatedRequest,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("limit", new DefaultValuePipe(10), ParseIntPipe) limit: number
  ) {
    const result = await this.auth.loginHistory(
      request.user.sub,
      page,
      Math.min(limit, 50)
    );
    return {
      message: "Riwayat login berhasil diambil",
      data: result.items,
      meta: result.meta
    };
  }

  @Post("change-password")
  @ApiBearerAuth()
  @UseGuards(AuthGuard("jwt"))
  async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto
  ) {
    await this.auth.changePassword(request.user.sub, dto);
    return { message: "Password berhasil diubah. Silakan login kembali.", data: null };
  }

  @Post("forgot-password")
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.forgotPassword(dto.email);
    return {
      message: "Jika email terdaftar, instruksi reset password akan dikirim.",
      data: null
    };
  }

  @Post("reset-password")
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto);
    return { message: "Password berhasil direset", data: null };
  }
}
