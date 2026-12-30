// #region interceptor
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    // Code here runs before the handler
    return next.handle().pipe(
      map((data) => ({ success: true, data })), // this runs after the handler
    );
  }
}
// #endregion
