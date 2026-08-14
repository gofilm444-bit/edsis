import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "../common/request.types";
import { PrismaService } from "../database/prisma.service";
import { PERMISSIONS_KEY } from "./permissions.decorator";

@Injectable()
export class PlatformGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const assignments = await this.prisma.platformUserRole.findMany({
      where: { userId: request.user.sub, role: { tenantId: null } },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } }
          }
        }
      }
    });
    const roles = assignments.map(({ role }) => role.code);
    const permissions = [
      ...new Set(
        assignments.flatMap(({ role }) =>
          role.permissions.map(({ permission }) => permission.code)
        )
      )
    ];
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass()
    ]) ?? [];
    if (
      assignments.length === 0 ||
      !required.every((permission) => permissions.includes(permission))
    ) {
      throw new ForbiddenException("Anda tidak memiliki permission platform yang diperlukan");
    }
    request.platform = { roles, permissions };
    return true;
  }
}
