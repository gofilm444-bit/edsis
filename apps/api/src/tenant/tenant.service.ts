import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import * as argon2 from "argon2";
import { AuditService } from "../audit/audit.service";
import { fieldError } from "../common/field-error";
import { PrismaService } from "../database/prisma.service";
import {
  CreateTenantUserDto,
  UpdateTenantProfileDto,
  UpdateTenantUserDto,
  UpdateUserRolesDto
} from "./dto/tenant.dto";

@Injectable()
export class TenantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async dashboard(tenantId: string, roles: string[], isRolePreview: boolean) {
    const [tenant, userCount] = await Promise.all([
      this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
      this.prisma.tenantMembership.count({
        where: { tenantId, status: "ACTIVE" }
      })
    ]);
    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        institutionType: tenant.institutionType
      },
      userCount,
      roles,
      isRolePreview,
      activeModules: ["BANK_SOAL", "CBT", "PENILAIAN", "AI_GENERATOR"],
      upcomingModules: []
    };
  }

  profile(tenantId: string) {
    return this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      include: { settings: true, domains: true }
    });
  }

  async updateProfile(
    tenantId: string,
    actorUserId: string,
    dto: UpdateTenantProfileDto
  ) {
    const previous = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: {
        name: true,
        email: true,
        phone: true,
        address: true,
        logoUrl: true,
        primaryColor: true
      }
    });
    const tenant = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: dto
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "TENANT_PROFILE_UPDATED",
      entityType: "Tenant",
      entityId: tenantId,
      metadata: {
        fields: Object.keys(dto),
        before: previous,
        after: {
          name: tenant.name,
          email: tenant.email,
          phone: tenant.phone,
          address: tenant.address,
          logoUrl: tenant.logoUrl,
          primaryColor: tenant.primaryColor
        }
      }
    });
    return tenant;
  }

  async users(input: {
    tenantId: string;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    roleCode?: string;
    sortBy?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const where = {
      tenantId: input.tenantId,
      ...(input.status ? { status: input.status as never } : {}),
      ...(input.roleCode
        ? { roles: { some: { role: { code: input.roleCode } } } }
        : {}),
      ...(input.search
        ? {
            user: {
              OR: [
                { fullName: { contains: input.search, mode: "insensitive" as const } },
                { email: { contains: input.search, mode: "insensitive" as const } }
              ]
            }
          }
        : {})
    };
    const sortOrder = input.sortOrder === "asc" ? "asc" : "desc";
    const orderBy =
      input.sortBy === "fullName"
        ? { user: { fullName: sortOrder } }
        : input.sortBy === "email"
          ? { user: { email: sortOrder } }
          : input.sortBy === "status"
            ? { status: sortOrder }
            : { createdAt: sortOrder };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tenantMembership.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: orderBy as never,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              avatarUrl: true,
              status: true,
              lastLoginAt: true,
              createdAt: true
            }
          },
          roles: { include: { role: { select: { id: true, code: true, name: true } } } }
        }
      }),
      this.prisma.tenantMembership.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async user(tenantId: string, userId: string) {
    const membership = await this.prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            avatarUrl: true,
            status: true,
            lastLoginAt: true,
            createdAt: true,
            updatedAt: true
          }
        },
        roles: { include: { role: true } }
      }
    });
    if (!membership) throw new NotFoundException("Pengguna tenant tidak ditemukan");
    return membership;
  }

  async createUser(tenantId: string, actorUserId: string, dto: CreateTenantUserDto) {
    if (dto.roleCodes.includes("SUPER_ADMIN")) {
      throw new ForbiddenException({
        code: "FORBIDDEN_PLATFORM_ROLE",
        message: "Anda tidak memiliki kewenangan untuk memberikan role platform.",
        details: [
          fieldError(
            "roleCodes",
            "FORBIDDEN_PLATFORM_ROLE",
            "Anda tidak memiliki kewenangan untuk memberikan role platform."
          )
        ]
      });
    }
    const email = dto.email.trim().toLowerCase();
    const roles = await this.validTenantRoles(tenantId, dto.roleCodes);
    const existingMembership = await this.prisma.tenantMembership.findFirst({
      where: { tenantId, user: { email } }
    });
    if (existingMembership) {
      throw new ConflictException({
        code: "EMAIL_ALREADY_USED",
        message: "Email ini sudah terdaftar. Gunakan email lain.",
        details: [
          fieldError(
            "email",
            "EMAIL_ALREADY_USED",
            "Email ini sudah terdaftar. Gunakan email lain."
          )
        ]
      });
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      try {
        const existingUser = await tx.user.findUnique({ where: { email } });
        const user =
          existingUser ??
          (await tx.user.create({
            data: {
              email,
              fullName: dto.fullName.trim(),
              phone: dto.phone?.trim() || null,
              passwordHash: await argon2.hash(dto.password)
            }
          }));
        return tx.tenantMembership.create({
          data: {
            tenantId,
            userId: user.id,
            roles: { create: roles.map((role) => ({ roleId: role.id })) }
          },
          include: { user: true, roles: { include: { role: true } } }
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw new ConflictException({
            code: "EMAIL_ALREADY_USED",
            message: "Email ini sudah terdaftar. Gunakan email lain.",
            details: [
              fieldError(
                "email",
                "EMAIL_ALREADY_USED",
                "Email ini sudah terdaftar. Gunakan email lain."
              )
            ]
          });
        }
        throw error;
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "TENANT_USER_CREATED",
      entityType: "User",
      entityId: membership.userId,
      metadata: { roleCodes: dto.roleCodes }
    });
    return membership;
  }

  async updateUser(
    tenantId: string,
    actorUserId: string,
    userId: string,
    dto: UpdateTenantUserDto
  ) {
    const previousMembership = await this.user(tenantId, userId);
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...dto,
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {})
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        status: true
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "TENANT_USER_UPDATED",
      entityType: "User",
      entityId: userId,
      metadata: {
        fields: Object.keys(dto),
        before: {
          fullName: previousMembership.user.fullName,
          phone: previousMembership.user.phone
        },
        after: {
          fullName: user.fullName,
          phone: user.phone
        }
      }
    });
    return user;
  }

  async deleteUser(tenantId: string, actorUserId: string, userId: string) {
    if (actorUserId === userId) {
      throw new BadRequestException("Anda tidak dapat menghapus keanggotaan sendiri");
    }
    const membership = await this.prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      include: { roles: { include: { role: true } } }
    });
    if (!membership) throw new NotFoundException("Pengguna tenant tidak ditemukan");
    await this.prisma.tenantMembership.delete({ where: { id: membership.id } });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "TENANT_USER_REMOVED",
      entityType: "User",
      entityId: userId,
      metadata: {
        removedRoles: membership.roles.map(({ role }) => role.code)
      }
    });
  }

  async updateRoles(
    tenantId: string,
    actorUserId: string,
    userId: string,
    dto: UpdateUserRolesDto
  ) {
    if (dto.roleCodes.includes("SUPER_ADMIN")) {
      throw new ForbiddenException({
        code: "FORBIDDEN_PLATFORM_ROLE",
        message: "Anda tidak memiliki kewenangan untuk memberikan role platform.",
        details: [
          fieldError(
            "roleCodes",
            "FORBIDDEN_PLATFORM_ROLE",
            "Anda tidak memiliki kewenangan untuk memberikan role platform."
          )
        ]
      });
    }
    const roles = await this.validTenantRoles(tenantId, dto.roleCodes);
    const membership = await this.prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      include: { roles: { include: { role: true } } }
    });
    if (!membership) throw new NotFoundException("Pengguna tenant tidak ditemukan");
    await this.prisma.$transaction([
      this.prisma.membershipRole.deleteMany({ where: { membershipId: membership.id } }),
      ...roles.map((role) =>
        this.prisma.membershipRole.create({
          data: { membershipId: membership.id, roleId: role.id }
        })
      )
    ]);
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "TENANT_USER_ROLES_UPDATED",
      entityType: "User",
      entityId: userId,
      metadata: {
        before: membership.roles.map(({ role }) => role.code),
        after: dto.roleCodes
      }
    });
  }

  roles(tenantId: string) {
    return this.prisma.role.findMany({
      where: { tenantId },
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: "asc" }
    });
  }

  permissions() {
    return this.prisma.permission.findMany({
      where: { scope: "tenant" },
      orderBy: { code: "asc" }
    });
  }

  async auditLogs(input: {
    tenantId: string;
    page?: number;
    limit?: number;
    search?: string;
    action?: string;
    entityType?: string;
    actorUserId?: string;
    dateFrom?: string;
    dateTo?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const where = {
      tenantId: input.tenantId,
      ...(input.action
        ? { action: { contains: input.action, mode: "insensitive" as const } }
        : {}),
      ...(input.entityType ? { entityType: input.entityType } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      ...(input.search
        ? {
            OR: [
              { action: { contains: input.search, mode: "insensitive" as const } },
              { entityType: { contains: input.search, mode: "insensitive" as const } },
              { actor: { fullName: { contains: input.search, mode: "insensitive" as const } } },
              { actor: { email: { contains: input.search, mode: "insensitive" as const } } }
            ]
          }
        : {}),
      ...(input.dateFrom || input.dateTo
        ? {
            createdAt: {
              ...(input.dateFrom ? { gte: new Date(`${input.dateFrom}T00:00:00.000Z`) } : {}),
              ...(input.dateTo ? { lte: new Date(`${input.dateTo}T23:59:59.999Z`) } : {})
            }
          }
        : {})
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: input.sortOrder === "asc" ? "asc" : "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { actor: { select: { id: true, email: true, fullName: true } } }
      }),
      this.prisma.auditLog.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  private async validTenantRoles(tenantId: string, roleCodes: string[]) {
    const uniqueCodes = [...new Set(roleCodes)];
    const roles = await this.prisma.role.findMany({
      where: { tenantId, code: { in: uniqueCodes } }
    });
    if (roles.length !== uniqueCodes.length) {
      throw new BadRequestException({
        code: "ROLE_NOT_FOUND",
        message: "Role yang dipilih tidak tersedia. Muat ulang halaman dan pilih kembali role.",
        details: [
          fieldError(
            "roleCodes",
            "ROLE_NOT_FOUND",
            "Role yang dipilih tidak tersedia. Muat ulang halaman dan pilih kembali role."
          )
        ]
      });
    }
    return roles;
  }
}
