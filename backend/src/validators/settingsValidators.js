const { body } = require('express-validator');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const updateSettingsValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters'),
  body('currency').optional().isIn(SUPPORTED_CURRENCIES).withMessage('Unsupported currency'),
  body('timezone').optional().trim().isLength({ min: 2, max: 64 }),
  body('theme').optional().isIn(['dark', 'light']).withMessage('Theme must be dark or light'),
  body('notificationPreferences').optional().isObject(),
  body('notificationPreferences.budgetAlerts').optional().isBoolean(),
  body('notificationPreferences.billReminders').optional().isBoolean(),
  body('notificationPreferences.goalMilestones').optional().isBoolean(),
  body('notificationPreferences.securityAlerts').optional().isBoolean(),
  body('notificationPreferences.emailEnabled').optional().isBoolean(),
  body('notificationPreferences.budgetThresholdPercent').optional().isInt({ min: 10, max: 100 }),
  body('notificationPreferences.billReminderDaysBefore').optional().isInt({ min: 0, max: 30 }),
  body('budgetGuide').optional().isObject(),
  body('budgetGuide.enabled').optional().isBoolean(),
  body('budgetGuide.needsPercent').optional().isFloat({ min: 0, max: 100 }),
  body('budgetGuide.wantsPercent').optional().isFloat({ min: 0, max: 100 }),
  body('budgetGuide.savingsPercent').optional().isFloat({ min: 0, max: 100 })
];

const deleteAccountValidator = [
  body('confirmation')
    .equals('DELETE').withMessage('Please type DELETE to confirm permanent account deletion')
];

module.exports = {
  updateSettingsValidator,
  deleteAccountValidator
};
