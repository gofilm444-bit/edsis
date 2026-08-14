import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../common/request.types";
import { PrismaService } from "../database/prisma.service";

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const headerSlug = request.get("x-tenant-slug")?.trim().toLowerCase();
    const previewRole = request.get("x-preview-role")?.trim().toUpperCase();
    const hostname = request.hostname.split(".")[0]?.toLowerCase();
    const slug = headerSlug || (hostname && !["localhost", "api", "www"].includes(hostname) ? hostname : null);
    if (!slug) throw new NotFoundException("Tenant aktif tidak ditemukan pada request");

    const tenant = await this.prisma.tenant.findUnique({ where: { slug } });
    if (!tenant) throw new NotFoundException("Institusi tidak ditemukan");
    if (tenant.status !== "ACTIVE") {
      throw new ForbiddenException(
        tenant.status === "PENDING"
          ? "Institusi masih menunggu aktivasi"
          : "Institusi tidak aktif"
      );
    }

    if (previewRole) {
      const platformAccess = await this.prisma.platformUserRole.findFirst({
        where: {
          userId: request.user.sub,
          role: {
            tenantId: null,
            permissions: {
              some: {
                permission: { code: "platform.tenants.view" }
              }
            }
          }
        }
      });
      if (process.env.NODE_ENV === "production" || !platformAccess) {
        throw new ForbiddenException("Mode pratinjau role hanya tersedia untuk Super Admin development");
      }
      const role = await this.prisma.role.findUnique({
        where: {
          tenantId_code: {
            tenantId: tenant.id,
            code: previewRole
          }
        },
        include: {
          permissions: { include: { permission: true } }
        }
      });
      if (!role || role.code === "SUPER_ADMIN") {
        throw new ForbiddenException("Role pratinjau tidak valid untuk institusi ini");
      }
      if (!["GET", "HEAD"].includes(request.method)) {
        throw new ForbiddenException("Mode pratinjau role bersifat hanya-baca");
      }
      request.tenant = {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        roles: [role.code],
        permissions: role.permissions.map(({ permission }) => permission.code),
        isRolePreview: true
      };
      return true;
    }

    const membership = await this.prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: tenant.id, userId: request.user.sub } },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } }
              }
            }
          }
        }
      }
    });
    if (!membership || membership.status !== "ACTIVE") {
      throw new ForbiddenException("Anda bukan anggota aktif institusi ini");
    }
    request.tenant = {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      membershipId: membership.id,
      roles: membership.roles.map(({ role }) => role.code),
      permissions: [
        ...new Set(
          membership.roles.flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code)
          )
        )
      ],
      isRolePreview: false
    };
    return true;
  }
}
