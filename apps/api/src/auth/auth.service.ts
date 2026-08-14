import {
  Injectable,
  UnauthorizedException
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { randomBytes } from "crypto";
import * as argon2 from "argon2";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import { EmailQueueService } from "../jobs/email-queue.service";
import type {
  ChangePasswordDto,
  LoginDto,
  ResetPasswordDto,
  UpdateProfileDto
} from "./dto/auth.dto";

interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly emailQueue: EmailQueueService
  ) {}

  private refreshExpiry() {
    const value = this.config.get<string>("JWT_REFRESH_EXPIRES_IN", "7d");
    const match = /^(\d+)([dhm])$/.exec(value);
    if (!match) return new Date(Date.now() + 7 * 86_400_000);
    const amount = Number(match[1]);
    const unit = match[2];
    const multiplier = unit === "d" ? 86_400_000 : unit === "h" ? 3_600_000 : 60_000;
    return new Date(Date.now() + amount * multiplier);
  }

  private async createTokens(
    user: { id: string; email: string; isSuperAdmin: boolean },
    sessionId: string
  ) {
    const payload = {
      sub: user.id,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
      sessionId
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      expiresIn: this.config.get("JWT_ACCESS_EXPIRES_IN", "15m")
    });
    const refreshToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
      expiresIn: this.config.get("JWT_REFRESH_EXPIRES_IN", "7d")
    });
    return { accessToken, refreshToken };
  }

  private async platformAccess(userId: string) {
    const assignments = await this.prisma.platformUserRole.findMany({
      where: { userId, role: { tenantId: null } },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } }
          }
        }
      }
    });
    return {
      roles: assignments.map(({ role }) => role.code),
      permissions: [
        ...new Set(
          assignments.flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code)
          )
        )
      ],
      isSuperAdmin: assignments.some(({ role }) => role.code === "SUPER_ADMIN")
    };
  }

  async login(dto: LoginDto, metadata: RequestMetadata) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid =
      user?.status === "ACTIVE" &&
      !user.deletedAt &&
      (await argon2.verify(user.passwordHash, dto.password));

    await this.prisma.loginHistory.create({
      data: {
        userId: user?.id,
        email,
        success: Boolean(valid),
        reason: valid ? null : "INVALID_CREDENTIALS",
        ...metadata
      }
    });

    if (!user || !valid) {
      await this.audit.record({
        actorUserId: user?.id,
        action: "AUTH_LOGIN_FAILED",
        entityType: "User",
        entityId: user?.id,
        metadata: { email },
        ...metadata
      });
      throw new UnauthorizedException("Email atau password tidak valid");
    }

    const platformAccess = await this.platformAccess(user.id);
    const placeholderHash = await argon2.hash(randomBytes(32).toString("hex"));
    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: placeholderHash,
        expiresAt: this.refreshExpiry(),
        ...metadata
      }
    });
    const tokens = await this.createTokens(
      { ...user, isSuperAdmin: platformAccess.isSuperAdmin },
      session.id
    );
    await this.prisma.$transaction([
      this.prisma.userSession.update({
        where: { id: session.id },
        data: { refreshTokenHash: await argon2.hash(tokens.refreshToken) }
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      })
    ]);
    await this.audit.record({
      actorUserId: user.id,
      action: "AUTH_LOGIN_SUCCEEDED",
      entityType: "User",
      entityId: user.id,
      ...metadata
    });
    return {
      user: this.safeUser(user, platformAccess),
      ...tokens
    };
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string; sessionId: string; email: string; isSuperAdmin: boolean };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET")
      });
    } catch {
      throw new UnauthorizedException("Refresh token tidak valid");
    }
    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sessionId },
      include: { user: true }
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      !(await argon2.verify(session.refreshTokenHash, refreshToken))
    ) {
      throw new UnauthorizedException("Refresh token tidak valid atau telah digunakan");
    }

    const platformAccess = await this.platformAccess(session.user.id);
    const tokens = await this.createTokens(
      { ...session.user, isSuperAdmin: platformAccess.isSuperAdmin },
      session.id
    );
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { refreshTokenHash: await argon2.hash(tokens.refreshToken) }
    });
    return tokens;
  }

  async logout(userId: string, sessionId: string) {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() }
    });
    await this.audit.record({
      actorUserId: userId,
      action: "AUTH_LOGOUT",
      entityType: "UserSession",
      entityId: sessionId
    });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        memberships: {
          where: { status: "ACTIVE" },
          include: { tenant: true, roles: { include: { role: true } } }
        }
      }
    });
    const platformAccess = await this.platformAccess(user.id);
    return {
      ...this.safeUser(user, platformAccess),
      memberships: user.memberships.map((membership) => ({
        id: membership.id,
        tenant: {
          id: membership.tenant.id,
          name: membership.tenant.name,
          slug: membership.tenant.slug,
          status: membership.tenant.status
        },
        roles: membership.roles.map(({ role }) => role.code)
      }))
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName.trim(),
        phone: dto.phone?.trim() || null,
        avatarUrl: dto.avatarUrl?.trim() || null
      }
    });
    await this.audit.record({
      actorUserId: userId,
      action: "USER_PROFILE_UPDATED",
      entityType: "User",
      entityId: userId
    });
    return this.safeUser(user, await this.platformAccess(userId));
  }

  async sessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId,
        expiresAt: { gt: new Date() }
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
        updatedAt: true
      }
    });
    return sessions.map((session) => ({
      ...session,
      isCurrent: session.id === currentSessionId,
      isActive: !session.revokedAt
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId }
    });
    if (!session) throw new UnauthorizedException("Sesi tidak ditemukan");
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() }
    });
    await this.audit.record({
      actorUserId: userId,
      action: "AUTH_SESSION_REVOKED",
      entityType: "UserSession",
      entityId: session.id
    });
  }

  async loginHistory(userId: string, page = 1, limit = 10) {
    const where = { userId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.loginHistory.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          success: true,
          reason: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true
        }
      }),
      this.prisma.loginHistory.count({ where })
    ]);
    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new UnauthorizedException("Password saat ini tidak valid");
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await argon2.hash(dto.newPassword) }
      }),
      this.prisma.userSession.updateMany({
        where: { userId },
        data: { revokedAt: new Date() }
      })
    ]);
    await this.audit.record({
      actorUserId: userId,
      action: "AUTH_PASSWORD_CHANGED",
      entityType: "User",
      entityId: userId
    });
  }

  async forgotPassword(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;
    const token = randomBytes(32).toString("hex");
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: await argon2.hash(token),
        expiresAt: new Date(Date.now() + 30 * 60_000)
      }
    });
    const resetUrl = new URL("/reset-password", this.config.getOrThrow("APP_URL"));
    resetUrl.searchParams.set("token", token);
    await this.emailQueue.enqueuePasswordResetEmail({
      recipient: user.email,
      fullName: user.fullName,
      resetUrl: resetUrl.toString()
    });
    await this.audit.record({
      actorUserId: user.id,
      action: "AUTH_PASSWORD_RESET_REQUESTED",
      entityType: "User",
      entityId: user.id
    });
  }

  async resetPassword(dto: ResetPasswordDto) {
    const candidates = await this.prisma.passwordResetToken.findMany({
      where: { usedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true }
    });
    const reset = (
      await Promise.all(
        candidates.map(async (candidate) =>
          (await argon2.verify(candidate.tokenHash, dto.token)) ? candidate : null
        )
      )
    ).find(Boolean);
    if (!reset) throw new UnauthorizedException("Token reset tidak valid atau kedaluwarsa");
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: reset.userId },
        data: { passwordHash: await argon2.hash(dto.password) }
      }),
      this.prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() }
      }),
      this.prisma.userSession.updateMany({
        where: { userId: reset.userId },
        data: { revokedAt: new Date() }
      })
    ]);
    await this.audit.record({
      actorUserId: reset.userId,
      action: "AUTH_PASSWORD_RESET",
      entityType: "User",
      entityId: reset.userId
    });
  }

  private safeUser(user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
    status: string;
    isSuperAdmin: boolean;
    lastLoginAt: Date | null;
  }, platformAccess?: {
    roles: string[];
    permissions: string[];
    isSuperAdmin: boolean;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      status: user.status,
      isSuperAdmin: platformAccess?.isSuperAdmin ?? false,
      platformRoles: platformAccess?.roles ?? [],
      platformPermissions: platformAccess?.permissions ?? [],
      lastLoginAt: user.lastLoginAt
    };
  }
}
