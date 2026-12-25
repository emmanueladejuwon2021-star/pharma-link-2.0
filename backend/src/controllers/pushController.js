const PushSubscription = require('../models/PushSubscription');
const { getPublicVapidKey, isPushConfigured, sendPushToUser } = require('../services/pushService');

/**
 * GET /api/push/vapid-public-key
 */
async function getVapidPublicKey(req, res) {
  return res.status(200).json({
    success: true,
    configured: isPushConfigured(),
    publicKey: getPublicVapidKey()
  });
}

/**
 * POST /api/push/subscribe
 */
async function subscribe(req, res, next) {
  try {
    const userId = String(req.user._id);
    const subscription = req.body?.subscription || req.body;
    const endpoint = typeof subscription?.endpoint === 'string' ? subscription.endpoint.trim() : '';
    const keys = subscription?.keys || {};

    if (!endpoint || !keys.p256dh || !keys.auth) {
      return res.status(400).json({
        success: false,
        message: 'Invalid push subscription object.'
      });
    }

    const existing = await PushSubscription.findOne({ endpoint });
    if (existing) {
      existing.user = userId;
      existing.keys = { p256dh: String(keys.p256dh), auth: String(keys.auth) };
      existing.userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
      await existing.save();
    } else {
      await PushSubscription.create({
        user: userId,
        endpoint,
        keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) },
        userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
        createdAt: new Date()
      });
    }

    return res.status(200).json({
      success: true,
      configured: isPushConfigured(),
      message: 'Push notifications enabled on this device.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/push/unsubscribe
 */
async function unsubscribe(req, res, next) {
  try {
    const userId = String(req.user._id);
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (endpoint) {
      const existing = await PushSubscription.findOne({ endpoint, user: userId });
      if (existing) await PushSubscription.findByIdAndDelete(existing._id);
    } else {
      const subs = await PushSubscription.find({ user: userId });
      await Promise.all(subs.map((s) => PushSubscription.findByIdAndDelete(s._id)));
    }
    return res.status(200).json({
      success: true,
      message: 'Push notifications turned off on this device.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/push/test
 */
async function sendTestPush(req, res, next) {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Push delivery keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are not configured on the server yet.'
      });
    }
    const result = await sendPushToUser(req.user._id, {
      title: 'BD-Pharm Notifications Active',
      body: 'You will now get alerts for new posts, likes, comments, and messages!',
      url: '/#feed',
      tag: 'bdpharm-test'
    });
    return res.status(200).json({
      success: true,
      sent: result.sent || 0,
      message: result.sent > 0 ? 'Test notification sent!' : 'No active device subscription found. Enable push first.'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  sendTestPush
};
