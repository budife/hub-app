const config = require('../config/env');

function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';

  if (config.isDev) {
    console.error('Error:', err);
  }

  res.status(statusCode).json({
    error: {
      code: statusCode === 500 ? 'INTERNAL_ERROR' : err.code || 'ERROR',
      message,
      ...(config.isDev && { stack: err.stack }),
    },
  });
}

module.exports = errorHandler;
