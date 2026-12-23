const User = require('../models/User');
const Account = require('../models/Account');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const GoalContribution = require('../models/GoalContribution');
const Bill = require('../models/Bill');
const BillPayment = require('../models/BillPayment');
const Notification = require('../models/Notification');
const PasswordResetToken = require('../models/PasswordResetToken');
const { sanitizeUser } = require('./authController');
const { clearAuthCookie } = require('../utils/tokens');
const { BadRequestError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const getSettings = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

const updateSettings = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  const { name, currency, timezone, theme, notificationPreferences, budgetGuide } = req.body;

  if (name !== undefined) user.name = name.trim();
  if (currency !== undefined) user.currency = currency;
  if (timezone !== undefined) user.timezone = timezone.trim();
  if (theme !== undefined) user.theme = theme;

  if (notificationPreferences && typeof notificationPreferences === 'object') {
    const allowed = [
      'budgetAlerts',
      'billReminders',
      'goalMilestones',
      'securityAlerts',
      'emailEnabled',
      'budgetThresholdPercent',
      'billReminderDaysBefore'
    ];
    for (const key of allowed) {
      if (notificationPreferences[key] !== undefined) {
        user.notificationPreferences[key] = notificationPreferences[key];
      }
    }
  }

  if (budgetGuide && typeof budgetGuide === 'object') {
    const needs = budgetGuide.needsPercent ?? user.budgetGuide.needsPercent;
    const wants = budgetGuide.wantsPercent ?? user.budgetGuide.wantsPercent;
    const savings = budgetGuide.savingsPercent ?? user.budgetGuide.savingsPercent;
    if (Math.abs(Number(needs) + Number(wants) + Number(savings) - 100) > 0.01) {
      throw new BadRequestError('50/30/20 guide percentages must sum to 100%');
    }
    user.budgetGuide.enabled = budgetGuide.enabled ?? user.budgetGuide.enabled;
    user.budgetGuide.needsPercent = Number(needs);
    user.budgetGuide.wantsPercent = Number(wants);
    user.budgetGuide.savingsPercent = Number(savings);
  }

  await user.save();
  return sendSuccess(res, { user: sanitizeUser(user) }, 'Settings saved successfully');
});

const exportPersonalData = asyncHandler(async (req, res) => {
  const [accounts, categories, transactions, budgets, goals, contributions, bills, billPayments, notifications] = await Promise.all([
    Account.find({ userId: req.userId }).lean(),
    Category.find({ userId: req.userId }).lean(),
    Transaction.find({ userId: req.userId }).sort({ transactionDate: -1 }).lean(),
    Budget.find({ userId: req.userId }).lean(),
    SavingsGoal.find({ userId: req.userId }).lean(),
    GoalContribution.find({ userId: req.userId }).lean(),
    Bill.find({ userId: req.userId }).lean(),
    BillPayment.find({ userId: req.userId }).lean(),
    Notification.find({ userId: req.userId }).lean()
  ]);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    application: 'Expense Tracker System',
    profile: sanitizeUser(req.user),
    accounts,
    categories,
    transactions,
    budgets,
    savingsGoals: goals,
    goalContributions: contributions,
    bills,
    billPayments,
    notifications
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="expense-tracker-data-${new Date().toISOString().slice(0, 10)}.json"`);
  return res.status(200).send(JSON.stringify(exportPayload, null, 2));
});

const deleteUserAccount = asyncHandler(async (req, res) => {
  const uid = req.userId;
  await Promise.all([
    Transaction.deleteMany({ userId: uid }),
    GoalContribution.deleteMany({ userId: uid }),
    SavingsGoal.deleteMany({ userId: uid }),
    BillPayment.deleteMany({ userId: uid }),
    Bill.deleteMany({ userId: uid }),
    Budget.deleteMany({ userId: uid }),
    Category.deleteMany({ userId: uid }),
    Account.deleteMany({ userId: uid }),
    Notification.deleteMany({ userId: uid }),
    PasswordResetToken.deleteMany({ userId: uid }),
    User.deleteOne({ _id: uid })
  ]);

  clearAuthCookie(res);
  return sendSuccess(res, null, 'Your account and all associated data have been permanently deleted');
});

module.exports = {
  getSettings,
  updateSettings,
  exportPersonalData,
  deleteUserAccount
};
