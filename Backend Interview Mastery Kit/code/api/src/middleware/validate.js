// #region validate
import { BadRequestError } from '../errors/AppError.js';

// schemas: { body, params, query }. Clean values go to req.validated.
// In Express 5 req.query is a getter, so it cannot be overwritten.
export const validate = (schemas) => (req, res, next) => {
  const validated = {};
  const details = [];
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) validated[part] = result.data;
    else {
      for (const issue of result.error.issues) {
        details.push({ in: part, field: issue.path.join('.'), message: issue.message });
      }
    }
  }
  if (details.length > 0) throw new BadRequestError('Validation failed', details);
  req.validated = validated;
  next();
};
// #endregion
