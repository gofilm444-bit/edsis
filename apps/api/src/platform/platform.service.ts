import {
  BadRequestException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { TenantStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async list(input: {
    page?: number;
    limit?: number;
    search?: string;
    status?: TenantStatus;
    institutionType?: string;
    sortBy?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const allowedSortFields = new Set([
      "name",
      "slug",
      "status",
      "institutionType",
      "createdAt",
      "updatedAt"
    ]);
    const sortBy = allowedSortFields.has(input.sortBy ?? "")
      ? input.sortBy!
      : "createdAt";
    const sortOrder = input.sortOrder === "asc" ? "asc" : "desc";
    const where = {
      deletedAt: null,
      ...(input.status ? { status: input.status } : {}),
      ...(input.institutionType
        ? { institutionType: input.institutionType as never }
        : {}),
      ...(input.search
        ? {
            OR: [
              { name: { contains: input.search, mode: "insensitive" as const } },
              { slug: { contains: input.search, mode: "insensitive" as const } },
              { email: { contains: input.search, mode: "insensitive" as const } }
            ]
          }
        : {})
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tenant.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
        include: { _count: { select: { memberships: true } } }
      }),
      this.prisma.tenant.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async detail(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        settings: true,
        domains: true,
        memberships: {
          include: { user: { select: { id: true, email: true, fullName: true, status: true } } }
        }
      }
    });
    if (!tenant) throw new NotFoundException("Institusi tidak ditemukan");
    return tenant;
  }

  async setStatus(id: string, status: TenantStatus, actorUserId: string) {
    const previous = await this.prisma.tenant.findUnique({
      where: { id },
      select: { status: true }
    });
    if (!previous) throw new NotFoundException("Institusi tidak ditemukan");
    const tenant = await this.prisma.tenant.update({
      where: { id },
      data: { status }
    });
    const action =
      status === "ACTIVE"
        ? "TENANT_ACTIVATED"
        : status === "REJECTED"
          ? "TENANT_REJECTED"
          : "TENANT_SUSPENDED";
    await this.audit.record({
      tenantId: tenant.id,
      actorUserId,
      action,
      entityType: "Tenant",
      entityId: tenant.id,
      metadata: { before: { status: previous.status }, after: { status } }
    });
    return tenant;
  }

  async auditLogs(input: {
    page?: number;
    limit?: number;
    search?: string;
    action?: string;
    entityType?: string;
    tenantId?: string;
    actorUserId?: string;
    dateFrom?: string;
    dateTo?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const where = {
      ...(input.action
        ? { action: { contains: input.action, mode: "insensitive" as const } }
        : {}),
      ...(input.entityType ? { entityType: input.entityType } : {}),
      ...(input.tenantId ? { tenantId: input.tenantId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      ...(input.search
        ? {
            OR: [
              { action: { contains: input.search, mode: "insensitive" as const } },
              { entityType: { contains: input.search, mode: "insensitive" as const } },
              { actor: { fullName: { contains: input.search, mode: "insensitive" as const } } },
              { actor: { email: { contains: input.search, mode: "insensitive" as const } } },
              { tenant: { name: { contains: input.search, mode: "insensitive" as const } } }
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
        include: {
          tenant: { select: { id: true, name: true, slug: true } },
          actor: { select: { id: true, email: true, fullName: true } }
        }
      }),
      this.prisma.auditLog.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  platformRoles() {
    return this.prisma.role.findMany({
      where: { tenantId: null },
      orderBy: { name: "asc" },
      include: {
        permissions: { include: { permission: true } }
      }
    });
  }

  async platformUsers(input: {
    page?: number;
    limit?: number;
    search?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const where = {
      deletedAt: null,
      ...(input.search
        ? {
            OR: [
              { fullName: { contains: input.search, mode: "insensitive" as const } },
              { email: { contains: input.search, mode: "insensitive" as const } }
            ]
          }
        : {})
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { fullName: input.sortOrder === "desc" ? "desc" : "asc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          platformRoles: {
            include: {
              role: { select: { id: true, code: true, name: true } }
            }
          }
        }
      }),
      this.prisma.user.count({ where })
    ]);
    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  }

  async updatePlatformUserRoles(
    actorUserId: string,
    userId: string,
    roleCodes: string[]
  ) {
    const uniqueCodes = [...new Set(roleCodes)];
    const roles = await this.prisma.role.findMany({
      where: { tenantId: null, code: { in: uniqueCodes } }
    });
    if (roles.length !== uniqueCodes.length) {
      throw new BadRequestException("Satu atau lebih role platform tidak valid");
    }
    const current = await this.prisma.platformUserRole.findMany({
      where: { userId },
      include: { role: true }
    });
    if (
      actorUserId === userId &&
      current.some(({ role }) => role.code === "SUPER_ADMIN") &&
      !uniqueCodes.includes("SUPER_ADMIN")
    ) {
      throw new BadRequestException(
        "Super Admin tidak dapat mencabut role SUPER_ADMIN dari dirinya sendiri"
      );
    }
    await this.prisma.$transaction([
      this.prisma.platformUserRole.deleteMany({ where: { userId } }),
      ...roles.map((role) =>
        this.prisma.platformUserRole.create({
          data: { userId, roleId: role.id }
        })
      )
    ]);
    await this.audit.record({
      actorUserId,
      action: "PLATFORM_USER_ROLES_UPDATED",
      entityType: "User",
      entityId: userId,
      metadata: {
        before: current.map(({ role }) => role.code),
        after: uniqueCodes
      }
    });
  }
}
