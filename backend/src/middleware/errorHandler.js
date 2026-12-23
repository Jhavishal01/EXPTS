const mongoose = require('mongoose');
const multer = require('multer');
const { config } = require('../config/env');
const logger = require('../config/logger');
const { sendError } = require('../utils/response');

function notFoundHandler(req, res) {
  if (req.path.startsWith('/api/')) {
    return sendError(res, 404, `API endpoint not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND');
  }
  return res.status(404).send('Page not found');
}

function errorHandler(err, req, res, _next) {
  // Malformed JSON payload
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Invalid JSON payload in request body', 'INVALID_JSON');
  }

  // Multer upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 400, 'Uploaded file exceeds the 2 MB size limit', 'FILE_TOO_LARGE');
    }
    return sendError(res, 400, err.message, 'UPLOAD_ERROR');
  }

  // Mongoose invalid ObjectId
  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, 400, `Invalid identifier format for ${err.path}`, 'INVALID_ID');
  }

  // Mongoose validation error
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message
    }));
    return sendError(res, 400, details[0]?.message || 'Validation failed', 'VALIDATION_ERROR', details);
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return sendError(res, 409, `A record with this ${field} already exists`, 'DUPLICATE_KEY');
  }

  // Operational AppErrors
  if (err.isOperational) {
    return sendError(res, err.statusCode, err.message, err.code, err.details);
  }

  // Unexpected errors - never leak stack traces or internal details to clients
  logger.error('Unhandled error', {
    method: req.method,
    path: req.originalUrl,
    message: err.message,
    stack: config.isProduction ? undefined : err.stack
  });

  return sendError(res, 500, 'An unexpected error occurred. Please try again later.', 'INTERNAL_ERROR');
}

module.exports = {
  notFoundHandler,
  errorHandler
};
