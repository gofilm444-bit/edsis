import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor
} from "@nestjs/common";
import { Observable, map } from "rxjs";

@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((result) => {
        if (result?.success === true) return result;
        const { message = "Permintaan berhasil", data = result, meta } = result ?? {};
        return { success: true, message, data, ...(meta ? { meta } : {}) };
      })
    );
  }
}
