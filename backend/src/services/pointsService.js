const crypto = require('crypto');
const PointTransaction = require('../models/PointTransaction');
const UserBadge = require('../models/UserBadge');

// Points awarded per action. Other modules (quiz/quests) may pass `meta.points` for custom actions.
const POINT_RULES = {
  post_created: 5,
  comment_created: 2,
  like_received: 1,
  material_uploaded: 10,
  relink_received: 1,
  quiz_completed: 5,
  quest_completed: 10,
  daily_login: 1
};

// Badges unlock on total points or on action counts.
const BADGES = [
  { key: 'first_post', name: 'First Post', description: 'Published your first post.', type: 'action', action: 'post_created', threshold: 1 },
  { key: 'conversationalist', name: 'Conversationalist', description: 'Posted 10 comments.', type: 'action', action: 'comment_created', threshold: 10 },
  { key: 'contributor', name: 'Material Contributor', description: 'Uploaded 3 materials.', type: 'action', action: 'material_uploaded', threshold: 3 },
  { key: 'appreciated', name: 'Appreciated', description: 'Received 10 likes.', type: 'action', action: 'like_received', threshold: 10 },
  { key: 'rising_star', name: 'Rising Star', description: 'Earned 50 points.', type: 'points', threshold: 50 },
  { key: 'scholar', name: 'Scholar', description: 'Earned 250 points.', type: 'points', threshold: 250 },
  { key: 'legend', name: 'Legend', description: 'Earned 1000 points.', type: 'points', threshold: 1000 }
];

function toObjectId(id) {
  return String(id);
}

async function getTotalPoints(userId) {
  const [row] = await PointTransaction.aggregate([
    { $match: { user: toObjectId(userId) } },
    { $group: { _id: null, total: { $sum: '$points' } } }
  ]);
  return row ? row.total : 0;
}

async function evaluateBadges(userId) {
  const uid = toObjectId(userId);
  const total = await getTotalPoints(uid);
  const counts = await PointTransaction.aggregate([
    { $match: { user: uid } },
    { $group: { _id: '$action', n: { $sum: 1 } } }
  ]);
  const byAction = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  const earned = [];
  for (const b of BADGES) {
    const value = b.type === 'points' ? total : byAction[b.action] || 0;
    if (value >= b.threshold) {
      try {
        await UserBadge.create({ user: uid, badge: b.key });
        earned.push(b.key);
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
  }
  return earned;
}

/**
 * Award points to a user for an action. Idempotent per meta.dedupeKey
 * (or meta.targetId / meta.refId). Never throws: failures are logged and
 * reported as { awarded: false } so it cannot break the calling request.
 * @returns {{awarded:boolean, points:number, total?:number, newBadges?:string[], reason?:string}}
 */
async function awardPoints(userId, action, meta = {}) {
  try {
    if (!userId || !String(userId).trim()) {
      return { awarded: false, points: 0, reason: 'invalid_user' };
    }
    const points = Number.isFinite(meta.points) ? meta.points : POINT_RULES[action];
    if (!Number.isFinite(points) || points <= 0) {
      return { awarded: false, points: 0, reason: 'unknown_action' };
    }
    const ref = meta.dedupeKey || meta.targetId || meta.refId;
    const dedupeKey = `${action}:${ref ? String(ref) : crypto.randomUUID()}`;
    const { points: _p, dedupeKey: _d, ...rest } = meta;
    try {
      await PointTransaction.create({ user: toObjectId(userId), action, points, dedupeKey, meta: rest });
    } catch (err) {
      if (err.code === 11000) return { awarded: false, points: 0, reason: 'duplicate' };
      throw err;
    }
    const newBadges = await evaluateBadges(userId);
    const total = await getTotalPoints(userId);
    return { awarded: true, points, total, newBadges };
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') console.error('awardPoints failed:', err.message);
    return { awarded: false, points: 0, reason: 'error' };
  }
}

module.exports = { awardPoints, getTotalPoints, evaluateBadges, POINT_RULES, BADGES };
