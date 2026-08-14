import {
  BadRequestException,
  ValidationPipe,
  type INestApplication,
  type ValidationError
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { ApiResponseInterceptor } from "./common/api-response.interceptor";
import type { FieldErrorDetail } from "./common/field-error";

const validationCodeByConstraint: Record<string, string> = {
  arrayMinSize: "REQUIRED_ROLE",
  isArray: "INVALID_ARRAY",
  isEmail: "INVALID_EMAIL",
  isNotEmpty: "REQUIRED_FIELD",
  isString: "INVALID_TEXT",
  matches: "INVALID_FORMAT",
  maxLength: "TOO_LONG",
  minLength: "TOO_SHORT"
};

function validationDetails(errors: ValidationError[], parent = ""): FieldErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const current = Object.entries(error.constraints ?? {}).map(
      ([constraint, message]) => ({
        field,
        code: validationCodeByConstraint[constraint] ?? "INVALID_FIELD",
        message
      })
    );
    return current.concat(validationDetails(error.children ?? [], field));
  });
}

export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService);
  const configuredOrigins = config
    .getOrThrow<string>("CORS_ORIGIN")
    .split(",")
    .map((origin) => origin.trim());

  app.setGlobalPrefix("api/v1");
  app.use(helmet());
  app.use(cookieParser(config.getOrThrow<string>("COOKIE_SECRET")));
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void
    ) => {
      const isLocalDevelopmentOrigin =
        config.get<string>("NODE_ENV") === "development" &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin ?? "");

      if (!origin || configuredOrigins.includes(origin) || isLocalDevelopmentOrigin) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin tidak diizinkan oleh CORS"), false);
    },
    credentials: true
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) =>
        new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Data belum dapat disimpan. Periksa kembali kolom yang ditandai.",
          details: validationDetails(errors)
        })
    })
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new ApiResponseInterceptor());
}
