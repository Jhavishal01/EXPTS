const { body, param } = require('express-validator');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const budgetIdParam = [
  param('id').isMongoId().withMessage('Invalid budget ID')
];

const createBudgetValidator = [
  body('categoryId').isMongoId().withMessage('A valid category is required'),
  body('month').isInt({ min: 1, max: 12 }).withMessage('Month must be between 1 and 12'),
  body('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be valid'),
  body('limit')
    .notEmpty().withMessage('Budget limit is required')
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Budget limit must be a positive number'),
  body('currency').optional().isIn(SUPPORTED_CURRENCIES).withMessage('Unsupported currency'),
  body('alertThresholdPercent').optional().isInt({ min: 10, max: 100 }).withMessage('Alert threshold must be 10-100%'),
  body('notes').optional().trim().isLength({ max: 240 })
];

const updateBudgetValidator = [
  ...budgetIdParam,
  body('limit')
    .optional()
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Budget limit must be a positive number'),
  body('alertThresholdPercent').optional().isInt({ min: 10, max: 100 }).withMessage('Alert threshold must be 10-100%'),
  body('notes').optional().trim().isLength({ max: 240 })
];

module.exports = {
  budgetIdParam,
  createBudgetValidator,
  updateBudgetValidator
};
