const { body, param } = require('express-validator');
const { TRANSACTION_TYPES, PAYMENT_METHODS } = require('../models/Transaction');

const transactionIdParam = [
  param('id').isMongoId().withMessage('Invalid transaction ID')
];

const createTransactionValidator = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 120 }).withMessage('Title must be between 1 and 120 characters'),
  body('amount')
    .notEmpty().withMessage('Amount is required')
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Amount must be a positive number with up to 2 decimal places'),
  body('type')
    .isIn(TRANSACTION_TYPES).withMessage('Type must be income, expense, or transfer'),
  body('accountId')
    .isMongoId().withMessage('A valid source account is required'),
  body('destinationAccountId')
    .if(body('type').equals('transfer'))
    .isMongoId().withMessage('A valid destination account is required for transfers'),
  body('categoryId')
    .if(body('type').isIn(['income', 'expense']))
    .isMongoId().withMessage('A valid category is required'),
  body('paymentMethod')
    .optional()
    .isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
  body('transactionDate')
    .notEmpty().withMessage('Transaction date is required'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),
  body('tags')
    .optional()
    .custom((val) => Array.isArray(val) || typeof val === 'string')
    .withMessage('Tags must be an array or comma-separated string')
];

const updateTransactionValidator = [
  ...transactionIdParam,
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 120 }).withMessage('Title must be between 1 and 120 characters'),
  body('amount')
    .optional()
    .custom((val) => /^\d+(\.\d{1,2})?$/.test(String(val).replace(/,/g, '').trim()) && Number(String(val).replace(/,/g, '').trim()) > 0)
    .withMessage('Amount must be a positive number with up to 2 decimal places'),
  body('type')
    .optional()
    .isIn(TRANSACTION_TYPES).withMessage('Type must be income, expense, or transfer'),
  body('accountId')
    .optional()
    .isMongoId().withMessage('Invalid source account ID'),
  body('destinationAccountId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId().withMessage('Invalid destination account ID'),
  body('categoryId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId().withMessage('Invalid category ID'),
  body('paymentMethod')
    .optional()
    .isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters')
];

module.exports = {
  transactionIdParam,
  createTransactionValidator,
  updateTransactionValidator
};
