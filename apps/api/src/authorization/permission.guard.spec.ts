import { ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { PermissionGuard } from "./permission.guard";

describe("PermissionGuard", () => {
  const context = (permissions: string[]) =>
    ({
      getHandler: () => null,
      getClass: () => null,
      switchToHttp: () => ({
        getRequest: () => ({ tenant: { permissions } })
      })
    }) as unknown as ExecutionContext;

  it("mengizinkan user dengan permission yang dibutuhkan", () => {
    const reflector = {
      getAllAndOverride: () => ["tenant.users.view"]
    } as unknown as Reflector;
    expect(new PermissionGuard(reflector).canActivate(context(["tenant.users.view"]))).toBe(true);
  });

  it("mengembalikan 403 untuk user tanpa permission", () => {
    const reflector = {
      getAllAndOverride: () => ["tenant.users.view"]
    } as unknown as Reflector;
    expect(() => new PermissionGuard(reflector).canActivate(context([]))).toThrow(
      ForbiddenException
    );
  });
});
