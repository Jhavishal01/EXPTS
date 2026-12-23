function sendSuccess(res, data = null, message = 'Success', statusCode = 200, meta = undefined) {
  const payload = {
    success: true,
    message,
    data
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode = 500, message = 'Internal server error', code = 'INTERNAL_ERROR', details = undefined) {
  const payload = {
    success: false,
    message,
    code
  };
  if (details !== undefined) {
    payload.details = details;
  }
  return res.status(statusCode).json(payload);
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = {
  sendSuccess,
  sendError,
  asyncHandler
};
