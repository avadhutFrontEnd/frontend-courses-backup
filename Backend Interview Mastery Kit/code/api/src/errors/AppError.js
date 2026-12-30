// #region appError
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
// #endregion
