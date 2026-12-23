const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const Category = require('../models/Category');
const User = require('../models/User');
const { formatMoney } = require('../utils/money');
const { getMonthBounds } = require('./dateService');
const { sendNotificationEmail } = require('./emailService');
const logger = require('../config/logger');

async function createNotification({
  userId,
  type,
  title,
  message,
  severity = 'info',
  linkUrl = '',
  dedupKey = null,
  sendEmailIfEnabled = false
}) {
  try {
    if (dedupKey) {
      const existing = await Notification.findOne({ userId, dedupKey }).lean();
      if (existing) return existing;
    }

    const notification = await Notification.create({
      userId,
      type,
      title,
      message,
      severity,
      linkUrl,
      dedupKey: dedupKey || null
    });

    if (sendEmailIfEnabled) {
      const user = await User.findById(userId).select('name email notificationPreferences').lean();
      const prefs = user?.notificationPreferences || {};
      const allowedByType =
        (type.startsWith('budget_') && prefs.budgetAlerts !== false) ||
        (type.startsWith('bill_') && prefs.billReminders !== false) ||
        (type === 'goal_completed' && prefs.goalMilestones !== false) ||
        (type === 'security' && prefs.securityAlerts !== false);

      if (user && prefs.emailEnabled !== false && allowedByType) {
        await sendNotificationEmail(user.email, user.name, title, message);
      }
    }

    return notification;
  } catch (err) {
    // Handle race condition on unique dedupKey cleanly
    if (err.code === 11000 && dedupKey) {
      return Notification.findOne({ userId, dedupKey }).lean();
    }
    logger.error('Failed to create notification', { error: err.message, type });
    return null;
  }
}

async function checkBudgetAlertsForTransaction(userId, categoryId, transactionDate, currency) {
  if (!categoryId || !transactionDate) return;
  try {
    const user = await User.findById(userId).select('notificationPreferences').lean();
    if (user?.notificationPreferences?.budgetAlerts === false) return;

    const d = new Date(transactionDate);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;

    const budget = await Budget.findOne({ userId, categoryId, year, month, currency }).lean();
    if (!budget) return;

    const { start, end } = getMonthBounds(year, month);
    const agg = await Transaction.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          type: 'expense',
          categoryId: new mongoose.Types.ObjectId(categoryId),
          currency,
          transactionDate: { $gte: start, $lte: end }
        }
      },
      { $group: { _id: null, total: { $sum: '$amountMinor' } } }
    ]);

    const spentMinor = agg[0]?.total || 0;
    const utilization = (spentMinor / budget.limitMinor) * 100;
    const threshold = budget.alertThresholdPercent || user?.notificationPreferences?.budgetThresholdPercent || 80;
    const category = await Category.findById(categoryId).select('name').lean();
    const catName = category?.name || 'Category';
    const periodKey = `${year}-${String(month).padStart(2, '0')}`;

    if (spentMinor > budget.limitMinor) {
      await createNotification({
        userId,
        type: 'budget_exceeded',
        title: `Budget exceeded: ${catName}`,
        message: `You have spent ${formatMoney(spentMinor, currency)} against your ${formatMoney(budget.limitMinor, currency)} limit for ${periodKey} (${Math.round(utilization)}%).`,
        severity: 'danger',
        linkUrl: '/budgets.html',
        dedupKey: `budget_exceeded:${budget._id}:${periodKey}`,
        sendEmailIfEnabled: true
      });
    } else if (utilization >= threshold) {
      await createNotification({
        userId,
        type: 'budget_warning',
        title: `Budget alert: ${catName} (${Math.round(utilization)}%)`,
        message: `You have used ${formatMoney(spentMinor, currency)} of your ${formatMoney(budget.limitMinor, currency)} budget for ${periodKey}.`,
        severity: 'warning',
        linkUrl: '/budgets.html',
        dedupKey: `budget_warning:${budget._id}:${periodKey}`,
        sendEmailIfEnabled: true
      });
    }
  } catch (err) {
    logger.error('Budget alert check failed', { error: err.message });
  }
}

module.exports = {
  createNotification,
  checkBudgetAlertsForTransaction
};
