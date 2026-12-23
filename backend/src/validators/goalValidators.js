const { body, param } = require('express-validator');

const goalIdParam = [
  param('id').isMongoId().withMessage('Invalid goal ID')
];

const createGoalValidator = [
  body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Goal name must be between 1 and 100 characters'),
  body('targetAmount')
    .notEmpty().withMessage('Target amount is required')
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Target amount must be a positive number'),
  body('targetDate').notEmpty().withMessage('Target date is required'),
  body('linkedAccountId').isMongoId().withMessage('A valid linked account is required'),
  body('description').optional().trim().isLength({ max: 300 }),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Invalid hex color')
];

const updateGoalValidator = [
  ...goalIdParam,
  body('name').optional().trim().isLength({ min: 1, max: 100 }),
  body('targetAmount')
    .optional()
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Target amount must be a positive number'),
  body('linkedAccountId').optional().isMongoId().withMessage('Invalid linked account ID'),
  body('description').optional().trim().isLength({ max: 300 }),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Invalid hex color'),
  body('status').optional().isIn(['active', 'completed']).withMessage('Invalid status')
];

const contributeGoalValidator = [
  ...goalIdParam,
  body('amount')
    .notEmpty().withMessage('Contribution amount is required')
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Contribution amount must be a positive number'),
  body('sourceAccountId').isMongoId().withMessage('A valid source account is required'),
  body('note').optional().trim().isLength({ max: 240 })
];

module.exports = {
  goalIdParam,
  createGoalValidator,
  updateGoalValidator,
  contributeGoalValidator
};
