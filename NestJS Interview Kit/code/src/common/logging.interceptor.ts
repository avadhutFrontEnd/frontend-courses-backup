// #region interceptor
import { type CallHandler, type ExecutionContext, Injectable, Logger, type NestInterceptor } from '@nestjs/common';
import { finalize } from 'rxjs';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler) {
    const { method, url } = context.switchToHttp().getRequest();
    const start = Date.now();
    return next.handle().pipe(
      finalize(() => this.logger.log(`${method} ${url} ${Date.now() - start}ms`)), // success or error
    );
  }
}
// #endregion
