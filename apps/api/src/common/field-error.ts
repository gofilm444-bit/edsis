export interface FieldErrorDetail {
  field: string;
  code: string;
  message: string;
}

export function fieldError(
  field: string,
  code: string,
  message: string
): FieldErrorDetail {
  return { field, code, message };
}
