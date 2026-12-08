/**
 * Global error handler registered last, returning structured JSON { success: false, message }
 * with no stack trace leaked to the client.
 */
function errorHandler(err, _req, res, _next) {
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: details.join('; ') || 'Validation failed',
      errors: details,
    });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `Duplicate value for ${field}.`,
    });
  }

  if (err.name === 'VersionError') {
    return res.status(409).json({
      success: false,
      message: 'Conflict: parcel was updated concurrently by another agent. Please refresh and retry.',
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid identifier format for ${err.path}.`,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? 'Internal server error' : err.message || 'Request failed',
  });
}

module.exports = errorHandler;
