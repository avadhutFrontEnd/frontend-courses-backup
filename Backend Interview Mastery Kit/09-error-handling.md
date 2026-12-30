# 09. Error handling

More detail: lessons [20](../Nodejs%20Backend%20Kit/20-error-handling-in-async-code.md), [87](../Nodejs%20Backend%20Kit/87-error-handling-patterns.md) and [88](../Nodejs%20Backend%20Kit/88-uncaught-exceptions-unhandled-rejections.md).

---

### 1. Synchronous or asynchronous errors
**Say it:** A synchronous error is thrown on the current call stack, so try/catch gets it. An asynchronous error comes later, when that try block is already finished. It arrives in one of three ways: a rejected promise, an error as the first callback argument, or an `error` event.

```js
try {
  setTimeout(() => { throw new Error('late'); }, 10); // crashes the process
} catch { /* never runs */ }
```

### 2. Operational errors or programmer errors
**Say it:** Operational errors are expected problems in correct code: a timeout, wrong input, a missing record. I handle them with a clear answer or a retry. Programmer errors are bugs, like reading a property of undefined. I do not hide them. I log them, answer 500, and fix the code.

This one distinction decides everything else: which status to send, what to log, and whether to restart.

### 3. `try/catch` or `.catch()`
**Say it:** With await I use try/catch. `.catch` is handy when I start something without waiting, such as `sendMetric().catch(logError)`, or to give one call a default value.

**Rule:** catch an error only where you can do something useful: retry, use a fallback, or translate it. Otherwise let it go up. A `catch (e) { console.log(e) }` that continues as if nothing happened is the worst choice.

### 4. Global exception handling
**Say it:** I have two levels. The Express error middleware handles everything that goes wrong in a request. The process-level handlers are the last safety net: they log and exit, and the platform starts a clean process.

### 5 and 6. `uncaughtException` and `unhandledRejection`
**Say it:** The first is for a thrown error nobody caught, the second for a rejected promise nobody handled. Since Node 15, an unhandled rejection becomes an uncaught exception by default and ends the process.

<!-- code: node/process-errors.js#processErrors -->
```js
// Last resort only: log it, then leave. The process may be in a broken state.
process.on('uncaughtException', (error, origin) => {
  console.error('fatal', origin, error.message); // origin says if it was a throw or a rejection
  process.exit(1); // the supervisor (Docker, Kubernetes, PM2) starts a clean process
});
```

**Why not just continue?** The error stopped some code half way. A lock, a transaction or a connection may be left open. Nobody knows the state, so a clean restart is safer.
**Trap:** adding an `unhandledRejection` handler that only logs turns off the crash. You then keep running with a hidden bug.

### 7. Custom error classes
**Say it:** I make a base class with a status code, a stable code for clients, and a flag that says it is expected. Then small classes such as NotFoundError. The service throws them and knows nothing about HTTP responses.

<!-- code: api/src/errors/AppError.js#appError -->
```js
export class AppError extends Error {
  constructor(message, statusCode = 500, { code = 'ERROR', details, cause } = {}) {
    super(message, { cause });
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;             // stable text for the client to check, such as EMAIL_TAKEN
    this.details = details;
    this.isOperational = true;    // expected problem, safe to show to the client
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details) { super(message, 400, { code: 'BAD_REQUEST', details }); }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') { super(message, 401, { code: 'UNAUTHORIZED' }); }
}
export class ForbiddenError extends AppError {
  constructor(message = 'Not allowed') { super(message, 403, { code: 'FORBIDDEN' }); }
}
export class NotFoundError extends AppError {
  constructor(resource = 'Resource') { super(`${resource} not found`, 404, { code: 'NOT_FOUND' }); }
}
export class ConflictError extends AppError {
  constructor(message = 'Conflict', code = 'CONFLICT') { super(message, 409, { code }); }
}
export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests, try again later') { super(message, 429, { code: 'TOO_MANY_REQUESTS' }); }
}
```

**Compared with the class in your question:** `Error.captureStackTrace` is not needed when you extend `Error`, because `super()` already records the stack. `status: "fail"` was replaced by a `code` such as `EMAIL_TAKEN`, which a frontend can check. `cause` keeps the original error for the log.

### 8. Error propagation
**Say it:** An error moves up the call stack, or up the chain of awaits, until something catches it. At a layer border I translate it and keep the original: `throw new AppError('Payment failed', 502, { cause: error })`.

### 9. Centralized error handling
**Say it:** All errors go to one Express middleware. It decides the status, writes the log and sends one response format. Route handlers stay short and never build error responses.

### 10. Graceful shutdown
**Say it:** On SIGTERM, I stop taking new connections, finish the running requests, close the database and queues, and exit with 0. A timer forces the exit if something hangs. Without this, each deploy cuts off users in the middle of a request.

<!-- code: node/graceful-server.js#graceful -->
```js
import http from 'node:http';

const server = http.createServer((req, res) => {
  if (req.url === '/health/ready') {
    res.statusCode = shuttingDown ? 503 : 200;
    return res.end();
  }
  setTimeout(() => res.end('finished'), 300); // a slow request
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return; // a second signal must not start this twice
  shuttingDown = true;
  console.log(`${signal}: draining`);

  // Safety net: if something hangs, leave before the platform sends SIGKILL
  setTimeout(() => {
    console.error('forced exit');
    process.exit(1);
  }, 10_000).unref();

  // Real deployments: wait a few seconds here, so the load balancer sees /health/ready fail
  await new Promise((resolve) => server.close(resolve)); // no new connections, finish current ones

  // Then close what the requests were using, in this order:
  // await worker.close();  await pool.end();  await redis.quit();
  console.log('closed cleanly');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM')); // Docker, Kubernetes, ECS
process.on('SIGINT', () => shutdown('SIGINT'));   // Ctrl+C

server.listen(process.env.PORT ?? 3000, () => console.log('listening'));
```

**Important details**
- Kubernetes sends SIGTERM and then waits 30 seconds by default before SIGKILL. SIGKILL cannot be caught, so finish earlier.
- `npm start` in a Dockerfile may not pass the signal on. Use `CMD ["node", "server.js"]`.
- Close in the right order: HTTP server first, then workers, then the database. Otherwise running requests lose their database.

---

# Coding question: the Express error handler

**Task:** handle `AppError` and send the right HTTP response.

<!-- code: api/src/middleware/errorHandler.js#errorHandler -->
```js
import multer from 'multer';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../errors/AppError.js';
import { sendError } from '../utils/response.js';

export const notFound = (req, res, next) => next(new NotFoundError(`Route ${req.method} ${req.path}`));

// Translate errors from libraries into our own error type
function normalize(error) {
  if (error instanceof AppError) return error;
  if (error.type === 'entity.parse.failed') return new BadRequestError('Body is not valid JSON');
  if (error.type === 'entity.too.large') return new AppError('Body is too large', 413, { code: 'TOO_LARGE' });
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return new AppError(error.message, tooLarge ? 413 : 400, { code: error.code });
  }
  if (error.code === '23505') return new ConflictError('That value already exists', 'DUPLICATE'); // unique violation
  if (error.code === '23503') return new ConflictError('Related record is missing or still in use', 'REFERENCE');
  return null; // unknown: a bug or an outage
}

export function createErrorHandler(logger) {
  // Express knows this is an error handler because it has four parameters. Keep all four.
  return (error, req, res, next) => {
    if (res.headersSent) return next(error); // too late for JSON: let Express close the connection
    const known = normalize(error);
    if (known) {
      logger.warn({ code: known.code, status: known.statusCode, requestId: req.id }, known.message);
      return sendError(res, known.statusCode, {
        code: known.code, message: known.message, details: known.details, requestId: req.id,
      });
    }
    logger.error({ err: error, requestId: req.id }, 'unexpected error'); // full details in the log only
    return sendError(res, 500, { code: 'INTERNAL', message: 'Something went wrong', requestId: req.id });
  };
}
```

**Explain it**
- **Four parameters.** Express counts them. With three, it is a normal middleware and errors never reach it.
- **`headersSent`.** If the response has started, you cannot send JSON any more. `next(error)` closes the connection.
- **Known errors** show their message. **Unknown errors** show only "Something went wrong" and a request id. The details go to the log. A stack trace in a response helps attackers.
- **Library errors** are translated in one place: bad JSON is 400 and not 500, and a unique violation from PostgreSQL is 409.
- Register it **last**, after all routes and after the 404 handler.

**Express 4 or 5?** In Express 5, a rejected promise in a handler goes to this middleware by itself. In Express 4 it does not, so you need `try/catch` with `next(error)`, or a wrapper:

```js
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
```
