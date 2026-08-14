import type { Request } from "express";

export interface JwtUser {
  sub: string;
  email: string;
  isSuperAdmin: boolean;
  sessionId: string;
}

export interface TenantContext {
  id: string;
  slug: string;
  name: string;
  membershipId?: string;
  permissions: string[];
  roles: string[];
  isRolePreview: boolean;
}

export interface AuthenticatedRequest extends Request {
  user: JwtUser;
  tenant?: TenantContext;
  platform?: {
    roles: string[];
    permissions: string[];
  };
}
