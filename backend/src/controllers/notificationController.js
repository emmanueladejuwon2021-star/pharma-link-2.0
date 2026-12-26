const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendPushToUser } = require('../services/pushService');

const TYPE_TO_PREF_KEY = {
  like: 'likes',
  comment: 'comments',
  reply: 'comments',
  relink: 'relinks',
  follow: 'follows',
  announcement: 'announcements',
  pans_broadcast: 'announcements',
  material_download: 'materials',
  material_helpful: 'materials'
};

function resolveNotificationUrl({ post, material, announcement, type }) {
  if (post) return `/#post/${post}`;
  if (material) return '/#vault';
  if (announcement) return '/#pans';
  if (String(type || '').startsWith('verification')) return '/#feed';
  return '/#feed';
}

/**
 * Internal helper to dispatch in-app and Web Push notifications
 */
async function sendNotification({
  recipient,
  sender = null,
  type,
  message,
  post = null,
  material = null,
  announcement = null
}) {
  try {
    if (!recipient || (sender && recipient.toString() === sender.toString())) {
      return null;
    }

    const prefKey = TYPE_TO_PREF_KEY[type];
    if (prefKey) {
      const recipientUser = await User.findById(recipient).select('notificationPreferences');
      if (recipientUser?.notificationPreferences && recipientUser.notificationPreferences[prefKey] === false) {
        return null;
      }
    }

    const notification = new Notification({
      recipient,
      sender,
      type,
      message,
      post,
      material,
      announcement
    });

    const saved = await notification.save();

    // Fire-and-forget outside-app Web Push notification
    sendPushToUser(recipient, {
      title: 'BD-Pharm',
      body: message || 'You have a new notification.',
      url: resolveNotificationUrl({ post, material, announcement, type }),
      tag: `bdpharm-${type || 'notif'}-${post || material || announcement || saved?._id || 'general'}`
    }).catch(() => {});

    return saved;
  } catch (error) {
    console.error('Failed to dispatch notification:', error);
    return null;
  }
}

/**
 * Retrieve notifications for authenticated student
 * GET /api/notifications?page=1&limit=20
 */
async function getNotifications(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const skip = (page - 1) * limit;
    const unreadOnly = req.query.unreadOnly === 'true';

    const listQuery = { recipient: req.user._id };
    if (unreadOnly) listQuery.isRead = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(listQuery)
        .populate('sender', 'fullName matricNumber level department avatar verificationStatus role')
        .populate('post', 'content category')
        .populate('material', 'title courseCode')
        .populate('announcement', 'title category priority')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(listQuery),
      Notification.countDocuments({ recipient: req.user._id, isRead: false })
    ]);

    return res.status(200).json({
      success: true,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      notifications: notifications.map((n) => n.toSafeNotification())
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fast endpoint for unread badge count
 * GET /api/notifications/unread-count
 */
async function getUnreadCount(req, res, next) {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      unreadCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark single notification as read
 * PATCH /api/notifications/:id/read
 */
async function markNotificationRead(req, res, next) {
  try {
    const { id } = req.params;

    const notification = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user._id },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found.'
      });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read.',
      unreadCount,
      notification: notification.toSafeNotification()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark all notifications as read
 * POST /api/notifications/mark-all-read
 */
async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read.',
      unreadCount: 0
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a single notification owned by current user
 * DELETE /api/notifications/:id
 */
async function deleteNotification(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await Notification.findOne({ _id: id, recipient: req.user._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    await Notification.findByIdAndDelete(existing._id);
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });
    return res.status(200).json({
      success: true,
      message: 'Notification deleted.',
      unreadCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Clear all notifications for current user
 * DELETE /api/notifications
 */
async function clearAllNotifications(req, res, next) {
  try {
    const items = await Notification.find({ recipient: req.user._id });
    await Promise.all((items || []).map((n) => Notification.findByIdAndDelete(n._id)));
    return res.status(200).json({
      success: true,
      message: 'All notifications cleared.',
      unreadCount: 0
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  sendNotification,
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications
};
