import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus
} from "@nestjs/common";
import type { Response } from "express";
import type { FieldErrorDetail } from "./field-error";

function isFieldErrorDetail(value: unknown): value is FieldErrorDetail {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as FieldErrorDetail).field === "string" &&
    typeof (value as FieldErrorDetail).code === "string" &&
    typeof (value as FieldErrorDetail).message === "string"
  );
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttp ? exception.getResponse() : null;
    const source = typeof body === "object" && body !== null ? body : {};
    const rawMessage = (source as { message?: string | string[] }).message;
    const rawDetails = (source as { details?: unknown[] }).details;
    const details = Array.isArray(rawDetails)
      ? rawDetails.filter(isFieldErrorDetail)
      : Array.isArray(rawMessage)
        ? rawMessage.map((message) => ({
            field: "form",
            code: "INVALID_FIELD",
            message
          }))
        : [];
    const message =
      status >= 500
        ? "Terjadi gangguan pada server. Data belum tersimpan. Silakan coba kembali."
        : Array.isArray(rawMessage)
          ? "Data belum dapat disimpan. Periksa kembali kolom yang ditandai."
          : rawMessage || (typeof body === "string" ? body : "Permintaan gagal");

    response.status(status).json({
      success: false,
      message,
      error: {
        code: (source as { code?: string }).code ?? `HTTP_${status}`,
        details
      }
    });
  }
}
