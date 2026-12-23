import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Express 5 sends errors from async handlers here automatically.
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const { path, message } = err.issues[0];
    return res.status(400).json({ message: `${path.join('.')}: ${message}` });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id' });
  if (err.code === 11000) return res.status(409).json({ message: 'This record already exists' });

  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Something went wrong' : err.message });
}
