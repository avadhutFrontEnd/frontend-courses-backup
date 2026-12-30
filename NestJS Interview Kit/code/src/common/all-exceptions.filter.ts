// #region filter
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

@Catch() // empty = catch everything. @Catch(HttpException) would catch only those.
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) { // expected: we threw it on purpose
      const body = exception.getResponse();
      const message = typeof body === 'string' ? body : (body as { message: unknown }).message;
      response.status(exception.getStatus()).json({ success: false, error: { message } });
      return;
    }
    this.logger.error(exception); // a bug: details go to the log, not to the client
    response.status(500).json({ success: false, error: { message: 'Something went wrong' } });
  }
}
// #endregion
