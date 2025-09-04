// Centralized error handler with structured responses
// Usage: next(new AppError('BUNDLE_CONFLICT','One or more unit slots unavailable', 409, { details: {...} }))
class AppError extends Error {
  constructor(code, message, httpStatus=400, details){
    super(message || code);
    this.code = code;
    this.httpStatus = httpStatus;
    if(details) this.details = details;
  }
}

function errorHandler(err, req, res, next){
  if(res.headersSent) return next(err);
  if(err instanceof AppError){
    return res.status(err.httpStatus).json({ error: { code: err.code, message: err.message, details: err.details || null } });
  }
  console.error('UnhandledError', err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
}

module.exports = { AppError, errorHandler };
