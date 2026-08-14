export interface ApiError {
  code: string;
  details?: unknown[];
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
  error?: ApiError;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  isSuperAdmin: boolean;
}
