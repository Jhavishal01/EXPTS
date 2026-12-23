const { body, param } = require('express-validator');
const { ACCOUNT_TYPES } = require('../models/Account');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const accountIdParam = [
  param('id').isMongoId().withMessage('Invalid account ID')
];

const createAccountValidator = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 80 }).withMessage('Account name must be between 1 and 80 characters'),
  body('type')
    .isIn(ACCOUNT_TYPES).withMessage('Invalid account type'),
  body('openingBalance')
    .optional({ nullable: true })
    .custom((val) => val === '' || val === null || val === undefined || /^-?\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()))
    .withMessage('Opening balance must be a valid number with up to 2 decimal places'),
  body('currency')
    .optional()
    .isIn(SUPPORTED_CURRENCIES).withMessage('Unsupported currency'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 240 }).withMessage('Description cannot exceed 240 characters'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 40 }),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid hex code')
];

const updateAccountValidator = [
  ...accountIdParam,
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 80 }).withMessage('Account name must be between 1 and 80 characters'),
  body('type')
    .optional()
    .isIn(ACCOUNT_TYPES).withMessage('Invalid account type'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 240 }).withMessage('Description cannot exceed 240 characters'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 40 }),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid hex code'),
  body('isArchived')
    .optional()
    .isBoolean().withMessage('isArchived must be a boolean')
];

module.exports = {
  accountIdParam,
  createAccountValidator,
  updateAccountValidator
};
