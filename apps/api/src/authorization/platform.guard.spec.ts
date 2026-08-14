import { ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { PlatformGuard } from "./platform.guard";

describe("PlatformGuard", () => {
  const context = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: "user-1" } })
    })
  } as unknown as ExecutionContext;

  it("mengizinkan permission platform dari role database", async () => {
    const prisma = {
      platformUserRole: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: {
              code: "SUPER_ADMIN",
              permissions: [
                { permission: { code: "platform.tenants.view" } }
              ]
            }
          }
        ])
      }
    };
    const reflector = {
      getAllAndOverride: () => ["platform.tenants.view"]
    } as unknown as Reflector;

    await expect(
      new PlatformGuard(prisma as never, reflector).canActivate(context)
    ).resolves.toBe(true);
  });

  it("menolak user tanpa permission platform", async () => {
    const prisma = {
      platformUserRole: { findMany: jest.fn().mockResolvedValue([]) }
    };
    const reflector = {
      getAllAndOverride: () => ["platform.tenants.view"]
    } as unknown as Reflector;

    await expect(
      new PlatformGuard(prisma as never, reflector).canActivate(context)
    ).rejects.toThrow(ForbiddenException);
  });
});
