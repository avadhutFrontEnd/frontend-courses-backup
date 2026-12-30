// #region setup
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/logging.interceptor.js';
import { ResponseInterceptor } from './common/response.interceptor.js';

export function setupApp(app: INestApplication) { // shared by main.ts and the tests
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,            // remove fields that are not in the DTO
    forbidNonWhitelisted: true, // or better: refuse them with 400
    transform: true,            // turn plain JSON into the DTO class
  }));
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();    // run onModuleDestroy and friends on SIGTERM
}
// #endregion
