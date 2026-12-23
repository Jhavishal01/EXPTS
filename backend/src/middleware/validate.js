const { validationResult } = require('express-validator');
const { BadRequestError } = require('../utils/errors');

function handleValidation(req, _res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const details = result.array({ onlyFirstError: true }).map((err) => ({
      field: err.path || err.param,
      message: err.msg
    }));
    return next(new BadRequestError(details[0].message, details));
  }
  return next();
}

module.exports = {
  handleValidation
};
