const { body, param } = require('express-validator');
const { CATEGORY_TYPES, BUDGET_BUCKETS } = require('../models/Category');

const categoryIdParam = [
  param('id').isMongoId().withMessage('Invalid category ID')
];

const createCategoryValidator = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 50 }).withMessage('Category name must be between 1 and 50 characters'),
  body('type')
    .isIn(CATEGORY_TYPES).withMessage('Type must be income or expense'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid hex code'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 40 }),
  body('bucket')
    .optional()
    .isIn(BUDGET_BUCKETS).withMessage('Invalid budget bucket')
];

const updateCategoryValidator = [
  ...categoryIdParam,
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 }).withMessage('Category name must be between 1 and 50 characters'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid hex code'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 40 }),
  body('bucket')
    .optional()
    .isIn(BUDGET_BUCKETS).withMessage('Invalid budget bucket')
];

module.exports = {
  categoryIdParam,
  createCategoryValidator,
  updateCategoryValidator
};
