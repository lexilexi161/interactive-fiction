export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: `nothing at ${req.method} ${req.path}` });
}

// Express recognises an error handler by its 4 arguments, so next has to stay
export function errorHandler(err, req, res, next) {
  // Prisma errors
  if (err.code === 'P2025') {
    const model = err.meta?.modelName?.toLowerCase() ?? 'record';
    return res.status(404).json({ error: `${model} not found` });
  }
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'this value is already used' });
  }
  if (err.code === 'P2003') {
    return res.status(409).json({ error: 'another record still depends on this one' });
  }

  // our own HttpError, and the ones express.json() throws (they have a status too)
  if (err.status >= 400 && err.status < 500) {
    const message = err.type === 'entity.parse.failed' ? 'the body is not valid JSON' : err.message;
    return res.status(err.status).json({ error: message, details: err.details });
  }

  console.error(err);
  res.status(500).json({ error: 'something went wrong on the server' });
}
