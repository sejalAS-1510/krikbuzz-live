// Express identifies error-handling middleware by its 4-argument signature
export const errorHandler = (err, _req, res, _next) => {
  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error('[Server Error]', err.message);
  }

  const isClientError = statusCode < 500;
  const message =
    isClientError && err.message ? err.message : 'Internal server error';

  res.status(statusCode).json({ error: message });
};
