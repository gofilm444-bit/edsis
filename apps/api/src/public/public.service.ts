import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import { RegisterTenantDto } from "./dto/register-tenant.dto";

const reservedSlugs = new Set([
  "www", "app", "api", "admin", "platform", "support",
  "help", "login", "register", "edsis"
]);

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async registerTenant(dto: RegisterTenantDto) {
    if (dto.password !== dto.passwordConfirmation) {
      throw new BadRequestException("Konfirmasi password tidak sama");
    }
    const slug = dto.slug.toLowerCase();
    const email = dto.administratorEmail.trim().toLowerCase();
    if (reservedSlugs.has(slug)) {
      throw new BadRequestException("Slug tersebut tidak dapat digunakan");
    }

    const [existingTenant, existingUser] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { slug } }),
      this.prisma.user.findUnique({ where: { email } })
    ]);
    if (existingTenant) throw new ConflictException("Slug institusi telah digunakan");
    if (existingUser) throw new ConflictException("Email administrator telah terdaftar");

    const passwordHash = await argon2.hash(dto.password);
    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.institutionName.trim(),
          slug,
          institutionType: dto.institutionType,
          email,
          status: "PENDING",
          settings: { create: {} }
        }
      });
      const user = await tx.user.create({
        data: {
          email,
          fullName: dto.administratorName.trim(),
          passwordHash,
          status: "ACTIVE"
        }
      });
      const tenantPermissions = await tx.permission.findMany({ where: { scope: "tenant" } });
      const questionPermissions = tenantPermissions
        .filter(({ code }) => code.startsWith("tenant.questions.") && code !== "tenant.questions.delete")
        .map(({ code }) => code);
      const cbtPermissions = tenantPermissions
        .filter(({ code }) => code.startsWith("tenant.cbt.") && code !== "tenant.cbt.delete")
        .map(({ code }) => code);
      const gradingPermissions = tenantPermissions
        .filter(({ code }) => code.startsWith("tenant.grading."))
        .map(({ code }) => code);
      const aiPermissions = tenantPermissions
        .filter(({ code }) => code.startsWith("tenant.ai."))
        .map(({ code }) => code);
      const roleDefinitions = [
        {
          name: "Administrator Institusi",
          code: "ADMIN_INSTITUSI",
          permissions: tenantPermissions.map(({ code }) => code)
        },
        {
          name: "Guru / Dosen",
          code: "GURU_DOSEN",
          permissions: [
            "tenant.dashboard.view",
            "tenant.users.view",
            ...questionPermissions,
            ...cbtPermissions,
            ...gradingPermissions,
            ...aiPermissions
          ]
        },
        {
          name: "Operator",
          code: "OPERATOR",
          permissions: [
            "tenant.dashboard.view",
            "tenant.users.view",
            "tenant.users.create",
            "tenant.users.update",
            ...questionPermissions,
            ...cbtPermissions,
            "tenant.grading.view",
            "tenant.ai.view"
          ]
        },
        {
          name: "Peserta",
          code: "PESERTA",
          permissions: [
            "tenant.dashboard.view",
            "tenant.cbt.take",
            "tenant.cbt.result"
          ]
        }
      ];
      const createdRoles = [];
      for (const definition of roleDefinitions) {
        createdRoles.push(
          await tx.role.create({
            data: {
              tenantId: tenant.id,
              name: definition.name,
              code: definition.code,
              isSystem: true,
              permissions: {
                create: tenantPermissions
                  .filter(({ code }) => definition.permissions.includes(code))
                  .map(({ id }) => ({ permissionId: id }))
              }
            }
          })
        );
      }
      const administratorRole = createdRoles.find(({ code }) => code === "ADMIN_INSTITUSI");
      if (!administratorRole) {
        throw new Error("Role administrator gagal disiapkan");
      }
      const membership = await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          roles: { create: { roleId: administratorRole.id } }
        }
      });
      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          actorUserId: user.id,
          action: "TENANT_REGISTERED",
          entityType: "Tenant",
          entityId: tenant.id,
          metadata: { slug }
        }
      });
      return { tenant, user, membership };
    });

    return {
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug,
        status: result.tenant.status
      },
      administrator: {
        id: result.user.id,
        email: result.user.email,
        fullName: result.user.fullName
      }
    };
  }
}
