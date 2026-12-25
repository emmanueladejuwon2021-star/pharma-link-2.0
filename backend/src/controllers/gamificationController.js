const PointTransaction = require('../models/PointTransaction');
const UserBadge = require('../models/UserBadge');
const { getTotalPoints, BADGES } = require('../services/pointsService');

const LEVELS = ['200L', '300L', '400L', '500L'];

function startOfWeek(d = new Date()) {
  const s = new Date(d);
  const day = (s.getUTCDay() + 6) % 7; // Monday start
  s.setUTCHours(0, 0, 0, 0);
  s.setUTCDate(s.getUTCDate() - day);
  return s;
}

async function getMyGamification(req, res, next) {
  try {
    const total = await getTotalPoints(req.user._id);
    const earned = await UserBadge.find({ user: req.user._id });
    const earnedMap = new Map(earned.map((e) => [e.badge, e.createdAt]));
    const badges = BADGES.map((b) => ({
      key: b.key,
      name: b.name,
      description: b.description,
      earned: earnedMap.has(b.key),
      earnedAt: earnedMap.get(b.key) || null
    }));
    const historyLimit = Math.min(Math.max(parseInt(req.query.historyLimit, 10) || 15, 1), 50);
    const [recent, recentTotal] = await Promise.all([
      PointTransaction.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .limit(historyLimit)
        .select('action points createdAt'),
      PointTransaction.countDocuments({ user: req.user._id })
    ]);
    return res.status(200).json({
      success: true,
      totalPoints: total,
      badges,
      recent,
      recentTotal
    });
  } catch (error) {
    next(error);
  }
}

async function getLeaderboard(req, res, next) {
  try {
    if (req.query.period && !['weekly', 'all-time'].includes(req.query.period)) {
      return res.status(400).json({ success: false, message: 'period must be weekly or all-time.' });
    }
    const period = req.query.period === 'weekly' ? 'weekly' : 'all-time';
    const level = req.query.level;
    if (level && !LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level.' });
    }
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

    const match = {};
    if (period === 'weekly') match.createdAt = { $gte: startOfWeek() };

    const pipeline = [
      { $match: match },
      { $group: { _id: '$user', points: { $sum: '$points' } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
      { $unwind: '$u' }
    ];
    if (level) pipeline.push({ $match: { 'u.level': level } });
    pipeline.push({ $match: { points: { $gt: 0 } } }, { $sort: { points: -1, _id: 1 } });
    const all = await PointTransaction.aggregate(pipeline);

    const entries = all.slice(0, limit).map((r, i) => ({
      rank: i + 1,
      userId: r._id,
      fullName: r.u.fullName,
      level: r.u.level,
      department: r.u.department,
      avatar: r.u.avatar || null,
      points: r.points
    }));
    const idx = all.findIndex((r) => String(r._id) === String(req.user._id));
    const me = idx >= 0 ? { rank: idx + 1, points: all[idx].points } : null;

    return res.status(200).json({ success: true, period, level: level || null, entries, me });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyGamification, getLeaderboard, startOfWeek };
