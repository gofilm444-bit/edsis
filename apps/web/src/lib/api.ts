import { rolePreviewStorageKey } from "./role-preview";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details: ApiErrorDetail[] = []
  ) {
    super(message);
  }
}

export interface ApiErrorDetail {
  field: string;
  code: string;
  message: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
  error?: { code: string; details?: ApiErrorDetail[] };
}

async function parseResponse<T>(response: Response): Promise<ApiEnvelope<T>> {
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok) {
    throw new ApiRequestError(
      payload.message || "Permintaan gagal",
      response.status,
      payload.error?.code,
      payload.error?.details ?? []
    );
  }
  return payload;
}

function clearClientSession() {
  sessionStorage.removeItem("edsis_access_token");
  sessionStorage.removeItem("edsis_tenant_slug");
  sessionStorage.removeItem("edsis_preview_role");
  sessionStorage.removeItem("edsis_is_super_admin");
  sessionStorage.removeItem("edsis_has_platform_access");
  sessionStorage.removeItem("edsis_tenant_roles");
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { tenantSlug?: string; skipAuthRefresh?: boolean } = {}
): Promise<ApiEnvelope<T>> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("content-type", "application/json");
  if (typeof window !== "undefined") {
    const token = sessionStorage.getItem("edsis_access_token");
    if (token) headers.set("authorization", `Bearer ${token}`);
    const tenant = options.tenantSlug ?? sessionStorage.getItem("edsis_tenant_slug");
    if (tenant) headers.set("x-tenant-slug", tenant);
    const previewRole = sessionStorage.getItem(rolePreviewStorageKey);
    if (previewRole) headers.set("x-preview-role", previewRole);
  }
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      credentials: "include"
    });

    if (
      response.status === 401 &&
      !options.skipAuthRefresh &&
      path !== "/auth/login" &&
      path !== "/auth/refresh"
    ) {
      const refreshResponse = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        credentials: "include"
      });
      const refreshPayload = await parseResponse<{ accessToken: string }>(
        refreshResponse
      );
      sessionStorage.setItem(
        "edsis_access_token",
        refreshPayload.data.accessToken
      );
      return apiRequest<T>(path, { ...options, skipAuthRefresh: true });
    }

    return parseResponse<T>(response);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 401 && options.skipAuthRefresh) {
        clearClientSession();
        window.location.href = "/login";
      }
      throw error;
    }
    throw new Error(
      "Tidak dapat terhubung ke server EDSIS. Periksa koneksi dan layanan API."
    );
  }
}
