---
title: "Interceptors and exception filters"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 06. Interceptors and exception filters

*11 min*

## Say it in 30 seconds

An interceptor wraps the handler, so it can run code before and after it. I use it to give all responses the same format, to log the duration, or to cache. An exception filter catches errors and decides what the client gets. I throw normal Nest exceptions, like NotFoundException, in the service, and one global filter turns everything into the same error format and hides the details of unexpected errors.

## Part 1: interceptors

<!-- code: src/common/response.interceptor.ts#interceptor -->
```ts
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
```

- `next.handle()` runs the handler. If you never call it, the handler does not run. That is how a cache interceptor works: it returns the stored value instead.
- The result is an **Observable** from RxJS. You need only a few operators:

| Operator | Use |
|---|---|
| `map` | Change the result |
| `tap` | Look at the result, change nothing |
| `catchError` | Change an error |
| `timeout` | Stop waiting after a time |
| `finalize` | Run at the end, for success and error |

**Logging the duration**

<!-- code: src/common/logging.interceptor.ts#interceptor -->
```ts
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
```

**Hiding fields:** Nest has a `ClassSerializerInterceptor`. Put `@Exclude()` on `password` in the class, and the field is left out of responses. It works only if you return class instances, not plain objects.

## Part 2: exception filters

Nest has a filter built in. If you throw `new NotFoundException('Order not found')`, the client gets 404 with a JSON body. For an unknown error it answers 500 "Internal server error". You write your own filter when you want your own format or central logging:

<!-- code: src/common/all-exceptions.filter.ts#filter -->
```ts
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
```

**Common exceptions**

| Class | Status |
|---|---|
| `BadRequestException` | 400 |
| `UnauthorizedException` | 401 |
| `ForbiddenException` | 403 |
| `NotFoundException` | 404 |
| `ConflictException` | 409 |
| `InternalServerErrorException` | 500 |

All of them extend `HttpException`.

**Where they are registered:** in `setupApp`, shown in lesson 04, with `useGlobalInterceptors` and `useGlobalFilters`.

## Common mistakes

- **Sending `error.message` for unknown errors.** It can contain SQL or server names. Log it, and answer with a general text.
- **try/catch in each controller.** Let errors go up to the filter. Catch only if you can do something useful, for example turn a duplicate email into a 409.
- **`tap` for logging the duration.** With a single function, `tap` does not run on errors. `finalize` does.
- **`@Res()` in a handler.** The interceptor's `map` then has no effect.

## ⭐ Interview lens

> **Q: What is an interceptor, and when do you use one?**  
> A: An interceptor wraps the route handler, so it can run code before it and after it. It gets the execution context and a `next.handle()` that returns an Observable of the result. I use it for work that belongs to many routes: putting all responses in the same shape with `map`, measuring how long a request takes, setting a timeout, or returning a cached result without calling the handler at all. On the way in they run from global to route, and on the way out in reverse.

> **Q: How do you handle errors globally in NestJS?**  
> A: In the services I throw Nest's own exceptions, like NotFoundException or ConflictException, and do not catch them in the controller. A global exception filter with an empty `@Catch()` receives everything. If it is an HttpException, I send its status and message. If not, it is a bug, so I log the full error and answer 500 with a general message. So all errors have one format, and no internal details reach the client.

> **Q: Interceptor `catchError` or exception filter: what is the difference?**  
> A: An interceptor sees errors from pipes, the handler and the service, but not from middleware or guards, because those run earlier. A filter is the last step and sees errors from every stage, if it is global. I use `catchError` to translate an error in a special case, and the filter to decide what the final response looks like.

> **Q: Should a service throw HTTP exceptions?**  
> A: Purists say no, because a service should not know about HTTP. The clean way is to throw my own domain error, such as OutOfStockError, and map it to a status in the filter. In many Nest projects, services throw NotFoundException directly, because it is simple and the service is used only by HTTP controllers. I would accept the simple way in a small project, and use domain errors when the same service also runs in queue workers.

## Cheat-card

- Interceptor = **before + after**, `next.handle().pipe(map(...))`.
- No `next.handle()` → the handler does not run (cache).
- `map` changes, `tap` looks, `finalize` always runs, `timeout` limits.
- Filter = `@Catch()` + `catch(exception, host)`.
- `HttpException` → its status. Everything else → log it, answer 500 with a general text.
- Interceptors do **not** see errors from guards. Filters do.
