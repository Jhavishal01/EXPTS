const Bill = require('../models/Bill');
const User = require('../models/User');
const { formatDateKey, startOfDayUTC } = require('./dateService');
const { formatMoney } = require('../utils/money');
const { createNotification } = require('./notificationService');
const logger = require('../config/logger');

function computeBillStatus(bill, nowRef = new Date()) {
  if (!bill.isActive) return { status: 'inactive', daysUntilDue: null };
  const today = startOfDayUTC(nowRef);
  const due = startOfDayUTC(new Date(bill.dueDate));
  const diffDays = Math.round((due.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) return { status: 'overdue', daysUntilDue: diffDays };
  if (diffDays === 0) return { status: 'due_today', daysUntilDue: 0 };
  if (diffDays <= (bill.reminderDaysBefore ?? 3)) return { status: 'due_soon', daysUntilDue: diffDays };
  return { status: 'upcoming', daysUntilDue: diffDays };
}

async function scanBillReminders(targetUserId = null) {
  const filter = { isActive: true };
  if (targetUserId) filter.userId = targetUserId;

  const bills = await Bill.find(filter).lean();
  const now = new Date();
  let generated = 0;

  // Cache user prefs per userId
  const userCache = new Map();

  for (const bill of bills) {
    const uid = String(bill.userId);
    if (!userCache.has(uid)) {
      const user = await User.findById(uid).select('notificationPreferences').lean();
      userCache.set(uid, user?.notificationPreferences || {});
    }
    const prefs = userCache.get(uid);
    if (prefs.billReminders === false) continue;

    const { status, daysUntilDue } = computeBillStatus(bill, now);
    const dueKey = formatDateKey(bill.dueDate);
    const remindWindow = bill.reminderDaysBefore ?? prefs.billReminderDaysBefore ?? 3;

    if (status === 'overdue') {
      const n = await createNotification({
        userId: bill.userId,
        type: 'bill_overdue',
        title: `Overdue ${bill.kind}: ${bill.name}`,
        message: `${bill.name} (${formatMoney(bill.amountMinor, bill.currency)}) was due on ${dueKey} (${Math.abs(daysUntilDue)} day(s) ago).`,
        severity: 'danger',
        linkUrl: '/bills.html',
        dedupKey: `bill_overdue:${bill._id}:${dueKey}`,
        sendEmailIfEnabled: true
      });
      if (n) generated++;
    } else if (daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= remindWindow) {
      const whenText = daysUntilDue === 0 ? 'today' : `in ${daysUntilDue} day(s)`;
      const n = await createNotification({
        userId: bill.userId,
        type: 'bill_upcoming',
        title: `Upcoming ${bill.kind}: ${bill.name}`,
        message: `${bill.name} (${formatMoney(bill.amountMinor, bill.currency)}) is due ${whenText} (${dueKey}).`,
        severity: 'warning',
        linkUrl: '/bills.html',
        dedupKey: `bill_upcoming:${bill._id}:${dueKey}`,
        sendEmailIfEnabled: true
      });
      if (n) generated++;
    }
  }

  logger.info('Bill reminder scan completed', { billsChecked: bills.length, notificationsChecked: generated });
  return { billsChecked: bills.length, notificationsChecked: generated };
}

module.exports = {
  computeBillStatus,
  scanBillReminders
};
