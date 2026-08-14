import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

const demoTenantSlug = process.env.DEMO_TENANT_SLUG?.trim() || "edsis-demo";
const demoTenantName = process.env.DEMO_TENANT_NAME?.trim() || "EDSIS Demo School";
const demoPassword = process.env.DEMO_USER_PASSWORD || process.env.SUPER_ADMIN_PASSWORD;
const demoUsers = [
  {
    email: "admin.demo@edsis.local",
    fullName: "Admin Demo EDSIS",
    roleCode: "ADMIN_INSTITUSI"
  },
  {
    email: "guru.demo@edsis.local",
    fullName: "Guru Demo EDSIS",
    roleCode: "GURU_DOSEN"
  },
  {
    email: "operator.demo@edsis.local",
    fullName: "Operator Demo EDSIS",
    roleCode: "OPERATOR"
  },
  {
    email: "peserta.demo@edsis.local",
    fullName: "Peserta Demo EDSIS",
    roleCode: "PESERTA"
  }
] as const;

const permissions = [
  ["platform.tenants.view", "platform"],
  ["platform.tenants.create", "platform"],
  ["platform.tenants.update", "platform"],
  ["platform.tenants.activate", "platform"],
  ["platform.tenants.suspend", "platform"],
  ["platform.audit.view", "platform"],
  ["platform.roles.manage", "platform"],
  ["tenant.dashboard.view", "tenant"],
  ["tenant.settings.view", "tenant"],
  ["tenant.settings.update", "tenant"],
  ["tenant.users.view", "tenant"],
  ["tenant.users.create", "tenant"],
  ["tenant.users.update", "tenant"],
  ["tenant.users.delete", "tenant"],
  ["tenant.roles.view", "tenant"],
  ["tenant.roles.manage", "tenant"],
  ["tenant.questions.view", "tenant"],
  ["tenant.questions.create", "tenant"],
  ["tenant.questions.update", "tenant"],
  ["tenant.questions.delete", "tenant"],
  ["tenant.questions.publish", "tenant"],
  ["tenant.cbt.view", "tenant"],
  ["tenant.cbt.create", "tenant"],
  ["tenant.cbt.update", "tenant"],
  ["tenant.cbt.delete", "tenant"],
  ["tenant.cbt.publish", "tenant"],
  ["tenant.cbt.take", "tenant"],
  ["tenant.cbt.result", "tenant"],
  ["tenant.grading.view", "tenant"],
  ["tenant.grading.manage", "tenant"],
  ["tenant.ai.view", "tenant"],
  ["tenant.ai.generate", "tenant"],
  ["tenant.ai.review", "tenant"],
  ["tenant.ai.import", "tenant"]
] as const;

async function main() {
  for (const [code, scope] of permissions) {
    await prisma.permission.upsert({
      where: { code },
      update: { scope },
      create: { code, scope, description: code }
    });
  }

  const tenantPermissions = await prisma.permission.findMany({
    where: { scope: "tenant" }
  });
  const tenantQuestionPermissions = tenantPermissions.filter(({ code }) =>
    code.startsWith("tenant.questions.")
  );
  const tenantCbtPermissions = tenantPermissions.filter(({ code }) =>
    code.startsWith("tenant.cbt.")
  );
  const tenantGradingPermissions = tenantPermissions.filter(({ code }) =>
    code.startsWith("tenant.grading.")
  );
  const tenantAiPermissions = tenantPermissions.filter(({ code }) =>
    code.startsWith("tenant.ai.")
  );
  const tenantRoleRules = [
    {
      code: "ADMIN_INSTITUSI",
      permissions: tenantPermissions.map(({ id }) => id)
    },
    {
      code: "GURU_DOSEN",
      permissions: tenantQuestionPermissions
        .filter(({ code }) => code !== "tenant.questions.delete")
        .map(({ id }) => id)
        .concat(
          tenantCbtPermissions
            .filter(({ code }) => code !== "tenant.cbt.delete")
            .map(({ id }) => id)
        )
        .concat(tenantGradingPermissions.map(({ id }) => id))
        .concat(tenantAiPermissions.map(({ id }) => id))
    },
    {
      code: "OPERATOR",
      permissions: tenantQuestionPermissions
        .filter(({ code }) => code !== "tenant.questions.delete")
        .map(({ id }) => id)
        .concat(
          tenantCbtPermissions
            .filter(({ code }) => code !== "tenant.cbt.delete")
            .map(({ id }) => id)
        )
        .concat(
          tenantGradingPermissions
            .filter(({ code }) => code === "tenant.grading.view")
            .map(({ id }) => id)
        )
        .concat(
          tenantAiPermissions
            .filter(({ code }) => code === "tenant.ai.view")
            .map(({ id }) => id)
        )
    },
    {
      code: "PESERTA",
      permissions: tenantCbtPermissions
        .filter(({ code }) => ["tenant.cbt.take", "tenant.cbt.result"].includes(code))
        .map(({ id }) => id)
    }
  ];
  for (const rule of tenantRoleRules) {
    const roles = await prisma.role.findMany({ where: { code: rule.code, tenantId: { not: null } } });
    for (const role of roles) {
      await prisma.rolePermission.createMany({
        data: rule.permissions.map((permissionId) => ({
          roleId: role.id,
          permissionId
        })),
        skipDuplicates: true
      });
    }
  }

  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (email && password) {
    const user = await prisma.user.upsert({
      where: { email },
      update: { isSuperAdmin: true, status: "ACTIVE" },
      create: {
        email,
        fullName: "Super Admin EDSIS",
        passwordHash: await argon2.hash(password),
        isSuperAdmin: true,
        emailVerifiedAt: new Date()
      }
    });
    const platformPermissions = await prisma.permission.findMany({
      where: { scope: "platform" }
    });
    let superAdminRole = await prisma.role.findFirst({
      where: { tenantId: null, code: "SUPER_ADMIN" }
    });
    if (!superAdminRole) {
      superAdminRole = await prisma.role.create({
        data: {
          tenantId: null,
          name: "Super Admin",
          code: "SUPER_ADMIN",
          description: "Akses penuh platform EDSIS",
          isSystem: true
        }
      });
    }
    await prisma.rolePermission.deleteMany({
      where: { roleId: superAdminRole.id }
    });
    await prisma.rolePermission.createMany({
      data: platformPermissions.map((permission) => ({
        roleId: superAdminRole.id,
        permissionId: permission.id
      })),
      skipDuplicates: true
    });
    await prisma.platformUserRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: superAdminRole.id
        }
      },
      update: {},
      create: {
        userId: user.id,
        roleId: superAdminRole.id
      }
    });
    console.log(`Super Admin development disiapkan untuk ${email}`);
  } else {
    console.warn("SUPER_ADMIN_EMAIL/PASSWORD tidak diisi; akun Super Admin tidak dibuat.");
  }

  if (demoPassword) {
    const tenant = await prisma.tenant.upsert({
      where: { slug: demoTenantSlug },
      update: {
        name: demoTenantName,
        institutionType: "SCHOOL",
        email: "demo@edsis.local",
        status: "ACTIVE",
        deletedAt: null
      },
      create: {
        name: demoTenantName,
        slug: demoTenantSlug,
        institutionType: "SCHOOL",
        email: "demo@edsis.local",
        status: "ACTIVE",
        settings: { create: {} }
      }
    });
    await prisma.tenantSetting.upsert({
      where: { tenantId: tenant.id },
      update: {},
      create: { tenantId: tenant.id }
    });

    const permissionIdsByCode = new Map(
      tenantPermissions.map((permission) => [permission.code, permission.id])
    );
    const permissionsFor = (codes: string[]) =>
      codes
        .map((code) => permissionIdsByCode.get(code))
        .filter((id): id is string => Boolean(id));
    const questionPermissionCodes = tenantQuestionPermissions
      .filter(({ code }) => code !== "tenant.questions.delete")
      .map(({ code }) => code);
    const cbtPermissionCodes = tenantCbtPermissions
      .filter(({ code }) => code !== "tenant.cbt.delete")
      .map(({ code }) => code);
    const gradingPermissionCodes = tenantGradingPermissions.map(({ code }) => code);
    const aiPermissionCodes = tenantAiPermissions.map(({ code }) => code);
    const roleDefinitions = [
      {
        name: "Administrator Institusi",
        code: "ADMIN_INSTITUSI",
        permissions: tenantPermissions.map(({ id }) => id)
      },
      {
        name: "Guru / Dosen",
        code: "GURU_DOSEN",
        permissions: permissionsFor([
          "tenant.dashboard.view",
          "tenant.users.view",
          ...questionPermissionCodes,
          ...cbtPermissionCodes,
          ...gradingPermissionCodes,
          ...aiPermissionCodes
        ])
      },
      {
        name: "Operator",
        code: "OPERATOR",
        permissions: permissionsFor([
          "tenant.dashboard.view",
          "tenant.users.view",
          "tenant.users.create",
          "tenant.users.update",
          ...questionPermissionCodes,
          ...cbtPermissionCodes,
          "tenant.grading.view",
          "tenant.ai.view"
        ])
      },
      {
        name: "Peserta",
        code: "PESERTA",
        permissions: permissionsFor([
          "tenant.dashboard.view",
          "tenant.cbt.take",
          "tenant.cbt.result"
        ])
      }
    ];

    for (const definition of roleDefinitions) {
      const role = await prisma.role.upsert({
        where: {
          tenantId_code: {
            tenantId: tenant.id,
            code: definition.code
          }
        },
        update: {
          name: definition.name,
          isSystem: true
        },
        create: {
          tenantId: tenant.id,
          name: definition.name,
          code: definition.code,
          isSystem: true
        }
      });
      await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
      await prisma.rolePermission.createMany({
        data: definition.permissions.map((permissionId) => ({
          roleId: role.id,
          permissionId
        })),
        skipDuplicates: true
      });
    }

    const hashedDemoPassword = await argon2.hash(demoPassword);
    for (const demoUser of demoUsers) {
      const user = await prisma.user.upsert({
        where: { email: demoUser.email },
        update: {
          fullName: demoUser.fullName,
          passwordHash: hashedDemoPassword,
          status: "ACTIVE",
          emailVerifiedAt: new Date()
        },
        create: {
          email: demoUser.email,
          fullName: demoUser.fullName,
          passwordHash: hashedDemoPassword,
          status: "ACTIVE",
          emailVerifiedAt: new Date()
        }
      });
      const membership = await prisma.tenantMembership.upsert({
        where: {
          tenantId_userId: {
            tenantId: tenant.id,
            userId: user.id
          }
        },
        update: { status: "ACTIVE" },
        create: {
          tenantId: tenant.id,
          userId: user.id,
          status: "ACTIVE"
        }
      });
      const role = await prisma.role.findUniqueOrThrow({
        where: {
          tenantId_code: {
            tenantId: tenant.id,
            code: demoUser.roleCode
          }
        }
      });
      await prisma.membershipRole.deleteMany({
        where: { membershipId: membership.id }
      });
      await prisma.membershipRole.create({
        data: {
          membershipId: membership.id,
          roleId: role.id
        }
      });
    }
    console.log(
      `Akun demo tenant ${demoTenantSlug} disiapkan: ${demoUsers
        .map(({ email }) => email)
        .join(", ")}`
    );
  } else {
    console.warn(
      "DEMO_USER_PASSWORD/SUPER_ADMIN_PASSWORD tidak diisi; akun demo tenant tidak dibuat."
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
