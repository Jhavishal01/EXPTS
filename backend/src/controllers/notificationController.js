const Notification = require('../models/Notification');
const { scanBillReminders } = require('../services/billService');
const { NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const listNotifications = asyncHandler(async (req, res) => {
  const filter = { userId: req.userId };
  if (req.query.unreadOnly === 'true') {
    filter.isRead = false;
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
    Notification.countDocuments({ userId: req.userId, isRead: false })
  ]);

  return sendSuccess(res, { notifications, unreadCount });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { isRead: true, readAt: new Date() },
    { new: true }
  );
  if (!notification) throw new NotFoundError('Notification not found');

  const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
  return sendSuccess(res, { notification, unreadCount }, 'Notification marked as read');
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { userId: req.userId, isRead: false },
    { isRead: true, readAt: new Date() }
  );
  return sendSuccess(res, { unreadCount: 0 }, 'All notifications marked as read');
});

const deleteNotification = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!notification) throw new NotFoundError('Notification not found');
  const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
  return sendSuccess(res, { unreadCount }, 'Notification deleted');
});

const refreshReminders = asyncHandler(async (req, res) => {
  const result = await scanBillReminders(req.userId);
  const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
  return sendSuccess(res, { ...result, unreadCount }, 'Reminders refreshed');
});

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  refreshReminders
};
