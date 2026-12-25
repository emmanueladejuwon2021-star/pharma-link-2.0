const express = require('express');
const {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications
} = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireAuth, getNotifications);
router.get('/unread-count', requireAuth, getUnreadCount);
router.patch('/:id/read', requireAuth, markNotificationRead);
router.post('/mark-all-read', requireAuth, markAllNotificationsRead);
router.delete('/:id', requireAuth, deleteNotification);
router.delete('/', requireAuth, clearAllNotifications);

module.exports = router;
