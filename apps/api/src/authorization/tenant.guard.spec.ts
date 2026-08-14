import { ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { TenantGuard } from "./tenant.guard";

describe("TenantGuard", () => {
  const request = {
    user: { sub: "user-a" },
    get: (header: string) => header === "x-tenant-slug" ? "tenant-a" : undefined,
    hostname: "localhost"
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request })
  } as unknown as ExecutionContext;

  it("menolak tenant PENDING", async () => {
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: "tenant-a",
          slug: "tenant-a",
          name: "Tenant A",
          status: "PENDING"
        })
      }
    };
    await expect(new TenantGuard(prisma as never).canActivate(context)).rejects.toThrow(
      ForbiddenException
    );
  });

  it("mengizinkan tenant ACTIVE dengan membership aktif", async () => {
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: "tenant-a",
          slug: "tenant-a",
          name: "Tenant A",
          status: "ACTIVE"
        })
      },
      tenantMembership: {
        findUnique: jest.fn().mockResolvedValue({
          id: "membership-a",
          status: "ACTIVE",
          roles: [
            {
              role: {
                code: "ADMIN_INSTITUSI",
                permissions: [{ permission: { code: "tenant.dashboard.view" } }]
              }
            }
          ]
        })
      }
    };
    await expect(new TenantGuard(prisma as never).canActivate(context)).resolves.toBe(true);
    expect((request as typeof request & { tenant: { id: string } }).tenant.id).toBe("tenant-a");
  });

  it("mengizinkan Super Admin development melihat tenant sebagai role tertentu", async () => {
    const previewRequest = {
      user: { sub: "super-admin", isSuperAdmin: true },
      get: (header: string) =>
        header === "x-tenant-slug"
          ? "tenant-a"
          : header === "x-preview-role"
            ? "GURU_DOSEN"
            : undefined,
      hostname: "localhost",
      method: "GET"
    };
    const previewContext = {
      switchToHttp: () => ({ getRequest: () => previewRequest })
    } as unknown as ExecutionContext;
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: "tenant-a",
          slug: "tenant-a",
          name: "Tenant A",
          status: "ACTIVE"
        })
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({
          code: "GURU_DOSEN",
          permissions: [
            { permission: { code: "tenant.dashboard.view" } },
            { permission: { code: "tenant.users.view" } }
          ]
        })
      },
      platformUserRole: {
        findFirst: jest.fn().mockResolvedValue({ userId: "super-admin" })
      }
    };

    await expect(new TenantGuard(prisma as never).canActivate(previewContext)).resolves.toBe(true);
    expect(
      (
        previewRequest as typeof previewRequest & {
          tenant: { roles: string[]; isRolePreview: boolean };
        }
      ).tenant
    ).toEqual(
      expect.objectContaining({
        roles: ["GURU_DOSEN"],
        isRolePreview: true
      })
    );
  });

  it("menolak mutasi saat Super Admin berada pada mode pratinjau", async () => {
    const previewRequest = {
      user: { sub: "super-admin", isSuperAdmin: true },
      get: (header: string) =>
        header === "x-tenant-slug"
          ? "tenant-a"
          : header === "x-preview-role"
            ? "ADMIN_INSTITUSI"
            : undefined,
      hostname: "localhost",
      method: "PATCH"
    };
    const previewContext = {
      switchToHttp: () => ({ getRequest: () => previewRequest })
    } as unknown as ExecutionContext;
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: "tenant-a",
          slug: "tenant-a",
          name: "Tenant A",
          status: "ACTIVE"
        })
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({
          code: "ADMIN_INSTITUSI",
          permissions: []
        })
      },
      platformUserRole: {
        findFirst: jest.fn().mockResolvedValue({ userId: "super-admin" })
      }
    };

    await expect(
      new TenantGuard(prisma as never).canActivate(previewContext)
    ).rejects.toThrow(ForbiddenException);
  });

  it("menolak user tenant A saat tidak memiliki membership tenant aktif", async () => {
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: "tenant-b",
          slug: "tenant-a",
          name: "Tenant B",
          status: "ACTIVE"
        })
      },
      tenantMembership: { findUnique: jest.fn().mockResolvedValue(null) }
    };
    await expect(new TenantGuard(prisma as never).canActivate(context)).rejects.toThrow(
      ForbiddenException
    );
  });
});
