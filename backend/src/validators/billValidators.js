const { body, param } = require('express-validator');
const { BILL_FREQUENCIES, BILL_KINDS } = require('../models/Bill');

const billIdParam = [
  param('id').isMongoId().withMessage('Invalid bill ID')
];

const createBillValidator = [
  body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Bill name must be between 1 and 100 characters'),
  body('kind').optional().isIn(BILL_KINDS).withMessage('Kind must be bill or subscription'),
  body('amount')
    .notEmpty().withMessage('Amount is required')
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Amount must be a positive number'),
  body('frequency').isIn(BILL_FREQUENCIES).withMessage('Invalid frequency'),
  body('dueDate').notEmpty().withMessage('Due date is required'),
  body('accountId').isMongoId().withMessage('A valid payment account is required'),
  body('categoryId').isMongoId().withMessage('A valid expense category is required'),
  body('reminderDaysBefore').optional().isInt({ min: 0, max: 30 }).withMessage('Reminder days must be 0-30'),
  body('notes').optional().trim().isLength({ max: 240 })
];

const updateBillValidator = [
  ...billIdParam,
  body('name').optional().trim().isLength({ min: 1, max: 100 }),
  body('kind').optional().isIn(BILL_KINDS),
  body('amount')
    .optional()
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Amount must be a positive number'),
  body('frequency').optional().isIn(BILL_FREQUENCIES),
  body('accountId').optional().isMongoId(),
  body('categoryId').optional().isMongoId(),
  body('reminderDaysBefore').optional().isInt({ min: 0, max: 30 }),
  body('notes').optional().trim().isLength({ max: 240 }),
  body('isActive').optional().isBoolean()
];

module.exports = {
  billIdParam,
  createBillValidator,
  updateBillValidator
};
