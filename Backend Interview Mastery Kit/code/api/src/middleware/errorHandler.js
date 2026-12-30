// #region errorHandler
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
// #endregion
