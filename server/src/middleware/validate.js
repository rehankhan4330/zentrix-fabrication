import { HttpError } from './errors.js';

/** Validates req[source] with a zod schema and replaces it with the parsed value (on req.valid). */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || '_';
        if (!fields[key]) fields[key] = issue.message;
      }
      return next(new HttpError(400, 'Please check the highlighted fields.', fields));
    }
    req.valid = req.valid || {};
    req.valid[source] = result.data;
    next();
  };
}
