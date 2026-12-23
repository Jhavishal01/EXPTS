const express = require('express');
const ctrl = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listNotifications);
router.post('/mark-all-read', ctrl.markAllAsRead);
router.post('/refresh-reminders', ctrl.refreshReminders);
router.patch('/:id/read', ctrl.markAsRead);
router.delete('/:id', ctrl.deleteNotification);

module.exports = router;
