const multer = require('multer');

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size.'
        : `File upload error: ${err.message}`;
    return res.status(400).json({
      success: false,
      message,
      errors: null
    });
  }

  let statusCode = err.statusCode || (res.statusCode >= 400 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';

  if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid resource identifier.';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (statusCode >= 500) {
    console.error('[API Error]', req.method, req.originalUrl, err.name || 'Error', err.message, err.stack);
  }
  if (isProd && statusCode >= 500) {
    message = 'Internal Server Error';
  }

  const response = {
    success: false,
    message,
    errors: err.errors || null
  };

  if (!isProd && err.stack) {
    response.stack = err.stack;
  }

  return res.status(statusCode).json(response);
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};
