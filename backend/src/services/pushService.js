const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');

let vapidConfigured = false;

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@bdpharm.vercel.app').trim();
  return { publicKey, privateKey, subject };
}

function isPushConfigured() {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

function ensureVapidConfigured() {
  if (vapidConfigured) return true;
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) return false;
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
    return true;
  } catch (err) {
    console.error('[WebPush] Invalid VAPID configuration:', err.message);
    return false;
  }
}

function getPublicVapidKey() {
  return getVapidConfig().publicKey || null;
}

/**
 * Send a Web Push notification to all registered devices for a user.
 * Gracefully no-ops if VAPID env vars are not configured.
 * Automatically deletes expired (404/410) subscriptions.
 */
async function sendPushToUser(userId, payload = {}) {
  try {
    if (!userId || !ensureVapidConfigured()) return { sent: 0, skipped: true };

    const subs = await PushSubscription.find({ user: String(userId) });
    if (!subs || subs.length === 0) return { sent: 0 };

    const body = JSON.stringify({
      title: payload.title || 'BD-Pharm',
      body: payload.body || 'You have a new update on BD-Pharm.',
      url: payload.url || '/#feed',
      tag: payload.tag || 'bdpharm-general'
    });

    let sent = 0;
    await Promise.all(
      subs.map(async (sub) => {
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return;
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys
            },
            body,
            { TTL: 86400 }
          );
          sent += 1;
        } catch (err) {
          const status = err?.statusCode;
          if (status === 404 || status === 410) {
            await PushSubscription.findByIdAndDelete(sub._id).catch(() => {});
          }
        }
      })
    );

    return { sent };
  } catch (err) {
    console.error('[WebPush] Failed to dispatch push:', err.message);
    return { sent: 0, error: err.message };
  }
}

/**
 * Send a Web Push notification to multiple user IDs (e.g., followers of a new post).
 */
async function sendPushToUsers(userIds, payload = {}) {
  if (!Array.isArray(userIds) || userIds.length === 0 || !ensureVapidConfigured()) {
    return { sent: 0, skipped: true };
  }
  const uniqueIds = Array.from(new Set(userIds.map((id) => String(id)).filter(Boolean))).slice(0, 100);
  const results = await Promise.all(uniqueIds.map((uid) => sendPushToUser(uid, payload)));
  const totalSent = results.reduce((sum, r) => sum + (r?.sent || 0), 0);
  return { sent: totalSent };
}

module.exports = {
  isPushConfigured,
  getPublicVapidKey,
  sendPushToUser,
  sendPushToUsers
};
