const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Material = require('../models/Material');
const User = require('../models/User');
const Report = require('../models/Report');
const Message = require('../models/Message');
const PointTransaction = require('../models/PointTransaction');
const UserBadge = require('../models/UserBadge');
const UserWarning = require('../models/UserWarning');
const AuditLog = require('../models/AuditLog');
const { sendNotification } = require('./notificationController');
const { recordAudit } = require('../services/auditService');
const { getSystemSettings } = require('../services/systemSettingsService');
const { BADGES } = require('../services/pointsService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const csvCell = (val) => {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  return `"${str.replace(/"/g, '""')}"`;
};

// ── 1. Content Moderation: Posts & Comments ──────────────────────────────────
async function listAdminPosts(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: rx }, { content: rx }, { courseCode: rx }, { category: rx }];
    }
    const posts = await Post.find(filter)
      .populate('author', 'fullName level department matricNumber role')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, posts });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminPost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });
    const reason = String(req.body?.reason || 'Removed by administration for policy violation.').trim();
    post.isDeleted = true;
    post.deletedAt = new Date();
    post.deletedBy = req.user._id;
    post.deletionReason = reason;
    await post.save();
    if (post.author) {
      await sendNotification({
        recipient: post.author,
        sender: req.user._id,
        type: 'announcement',
        message: `Your post was removed by Admin: ${reason}`
      });
    }
    await recordAudit({
      actor: req.user._id,
      action: 'post_deleted_admin',
      targetType: 'post',
      targetId: post._id,
      meta: { reason }
    });
    return res.status(200).json({ success: true, message: 'Post moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

async function listAdminComments(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (search) filter.content = new RegExp(escapeRegex(search), 'i');
    const comments = await Comment.find(filter)
      .populate('author', 'fullName level department')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, comments });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found.' });
    comment.isDeleted = true;
    comment.deletedAt = new Date();
    comment.deletedBy = req.user._id;
    await comment.save();
    await recordAudit({
      actor: req.user._id,
      action: 'comment_deleted_admin',
      targetType: 'comment',
      targetId: comment._id
    });
    return res.status(200).json({ success: true, message: 'Comment moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

// ── 2. Vault Moderation Queue ────────────────────────────────────────────────
async function listAdminMaterials(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const onlyUnverifiedOfficial = req.query.unverifiedOfficial === 'true';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (onlyUnverifiedOfficial) {
      filter.sourceType = 'official';
      filter.isVerifiedOfficial = { $ne: true };
    }
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: rx }, { courseCode: rx }, { sourceAttribution: rx }];
    }
    const materials = await Material.find(filter)
      .populate('uploader', 'fullName level department')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, materials });
  } catch (err) {
    next(err);
  }
}

async function toggleVerifyAdminMaterial(req, res, next) {
  try {
    const mat = await Material.findById(req.params.id);
    if (!mat) return res.status(404).json({ success: false, message: 'Material not found.' });
    mat.isVerifiedOfficial = !mat.isVerifiedOfficial;
    if (mat.isVerifiedOfficial) mat.sourceType = 'official';
    await mat.save();
    await recordAudit({
      actor: req.user._id,
      action: mat.isVerifiedOfficial ? 'material_verified_admin' : 'material_unverified_admin',
      targetType: 'material',
      targetId: mat._id
    });
    return res.status(200).json({ success: true, material: mat });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminMaterial(req, res, next) {
  try {
    const mat = await Material.findById(req.params.id);
    if (!mat) return res.status(404).json({ success: false, message: 'Material not found.' });
    mat.isDeleted = true;
    mat.deletedAt = new Date();
    mat.deletedBy = req.user._id;
    await mat.save();
    await recordAudit({
      actor: req.user._id,
      action: 'material_deleted_admin',
      targetType: 'material',
      targetId: mat._id
    });
    return res.status(200).json({ success: true, message: 'Material moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

// ── 4 & 9. User Warnings, Temp Mute & Direct Official Notice ─────────────────
async function warnOrMuteUser(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    const reason = String(req.body?.reason || '').trim();
    const muteHours = Math.max(0, Math.min(parseInt(req.body?.muteHours, 10) || 0, 24 * 90));
    const severity = ['notice', 'warning', 'strike'].includes(req.body?.severity) ? req.body.severity : 'warning';
    if (!reason) return res.status(400).json({ success: false, message: 'Reason is required.' });

    const warning = await UserWarning.create({
      user: target._id,
      issuedBy: req.user._id,
      reason,
      severity,
      muteHours
    });
    target.warningsCount = (target.warningsCount || 0) + 1;
    if (muteHours > 0) {
      target.mutedUntil = new Date(Date.now() + muteHours * 60 * 60 * 1000);
    }
    await target.save();

    await sendNotification({
      recipient: target._id,
      sender: req.user._id,
      type: 'announcement',
      message: muteHours > 0
        ? `Official ${severity}: ${reason} (Posting muted for ${muteHours}h)`
        : `Official ${severity}: ${reason}`
    });
    await recordAudit({
      actor: req.user._id,
      action: muteHours > 0 ? 'user_muted' : 'user_warned',
      targetType: 'user',
      targetId: target._id,
      meta: { reason, severity, muteHours }
    });
    return res.status(200).json({
      success: true,
      message: muteHours > 0 ? `User warned and muted for ${muteHours}h.` : 'Official warning issued.',
      warning,
      mutedUntil: target.mutedUntil || null,
      warningsCount: target.warningsCount
    });
  } catch (err) {
    next(err);
  }
}

async function unmuteUser(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    target.mutedUntil = null;
    await target.save();
    await recordAudit({ actor: req.user._id, action: 'user_unmuted', targetType: 'user', targetId: target._id });
    return res.status(200).json({ success: true, message: 'User unmuted successfully.' });
  } catch (err) {
    next(err);
  }
}

async function getUserWarnings(req, res, next) {
  try {
    const warnings = await UserWarning.find({ user: req.params.id }).sort({ createdAt: -1 }).limit(30);
    return res.status(200).json({ success: true, warnings });
  } catch (err) {
    next(err);
  }
}

async function notifyUserDirectly(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ success: false, message: 'Message is required.' });
    await sendNotification({
      recipient: target._id,
      sender: req.user._id,
      type: 'announcement',
      message: `Admin Notice: ${message}`
    });
    await recordAudit({
      actor: req.user._id,
      action: 'user_notified_direct',
      targetType: 'user',
      targetId: target._id,
      meta: { message }
    });
    return res.status(200).json({ success: true, message: `Official notice sent to ${target.fullName}.` });
  } catch (err) {
    next(err);
  }
}

// ── 5. Trash / Restore (Undo Delete) ─────────────────────────────────────────
async function listTrash(req, res, next) {
  try {
    const [posts, comments, materials] = await Promise.all([
      Post.find({ isDeleted: true }).populate('author', 'fullName level').sort({ updatedAt: -1 }).limit(30),
      Comment.find({ isDeleted: true }).populate('author', 'fullName level').sort({ updatedAt: -1 }).limit(30),
      Material.find({ isDeleted: true }).populate('uploader', 'fullName level').sort({ updatedAt: -1 }).limit(30)
    ]);
    return res.status(200).json({ success: true, trash: { posts, comments, materials } });
  } catch (err) {
    next(err);
  }
}

async function restoreTrashItem(req, res, next) {
  try {
    const { type, id } = req.params;
    const Model = type === 'post' ? Post : type === 'comment' ? Comment : type === 'material' ? Material : null;
    if (!Model) return res.status(400).json({ success: false, message: 'Invalid item type.' });
    const item = await Model.findById(id);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' });
    item.isDeleted = false;
    item.deletedAt = null;
    item.deletedBy = null;
    await item.save();
    await recordAudit({ actor: req.user._id, action: `trash_restored_${type}`, targetType: type, targetId: item._id });
    return res.status(200).json({ success: true, message: `${type} restored successfully.` });
  } catch (err) {
    next(err);
  }
}

// ── 6. Force Sign-Out / Session Revocation ───────────────────────────────────
async function revokeUserSessions(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (target.isSuperAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Cannot revoke super admin sessions.' });
    }
    target.tokensRevokedAt = new Date();
    await target.save();
    await recordAudit({ actor: req.user._id, action: 'user_sessions_revoked', targetType: 'user', targetId: target._id });
    return res.status(200).json({ success: true, message: `All active sessions revoked for ${target.fullName}.` });
  } catch (err) {
    next(err);
  }
}

// ── 7. Edit User Profile Details ─────────────────────────────────────────────
async function adminUpdateUserProfile(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    const { fullName, matricNumber, level, department, verificationStatus } = req.body || {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) target.fullName = fullName.trim();
    if (typeof matricNumber === 'string' && matricNumber.trim()) target.matricNumber = matricNumber.trim();
    if (['200L', '300L', '400L', '500L', 'Graduate'].includes(level)) target.level = level;
    if (typeof department === 'string') target.department = department.trim().toUpperCase() || null;
    if (['unverified', 'pending', 'verified', 'rejected'].includes(verificationStatus)) {
      target.verificationStatus = verificationStatus;
    }
    await target.save();
    await recordAudit({
      actor: req.user._id,
      action: 'user_profile_edited_admin',
      targetType: 'user',
      targetId: target._id,
      meta: { fullName: target.fullName, matricNumber: target.matricNumber, level: target.level, department: target.department }
    });
    return res.status(200).json({ success: true, message: 'User details updated.', user: target.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

// ── 8. Bulk Annual Level Promotion ───────────────────────────────────────────
async function promoteCohortLevels(req, res, next) {
  try {
    const previewOnly = req.body?.previewOnly !== false;
    const includeGraduates = Boolean(req.body?.includeGraduates);
    const verifiedOnly = req.body?.verifiedOnly !== false;

    const baseFilter = verifiedOnly ? { verificationStatus: 'verified' } : {};
    const [c200, c300, c400, c500] = await Promise.all([
      User.countDocuments({ ...baseFilter, level: '200L' }),
      User.countDocuments({ ...baseFilter, level: '300L' }),
      User.countDocuments({ ...baseFilter, level: '400L' }),
      User.countDocuments({ ...baseFilter, level: '500L' })
    ]);

    if (previewOnly) {
      return res.status(200).json({
        success: true,
        preview: { '200L->300L': c200, '300L->400L': c300, '400L->500L': c400, '500L->Graduate': includeGraduates ? c500 : 0 }
      });
    }

    // Order top-down so cohorts never cascade twice
    if (includeGraduates) {
      await User.updateMany({ ...baseFilter, level: '500L' }, { $set: { level: 'Graduate' } });
    }
    await User.updateMany({ ...baseFilter, level: '400L' }, { $set: { level: '500L' } });
    await User.updateMany({ ...baseFilter, level: '300L' }, { $set: { level: '400L' } });
    await User.updateMany({ ...baseFilter, level: '200L' }, { $set: { level: '300L' } });

    await recordAudit({
      actor: req.user._id,
      action: 'bulk_level_promotion',
      targetType: 'system',
      meta: { c200, c300, c400, graduated: includeGraduates ? c500 : 0 }
    });
    return res.status(200).json({
      success: true,
      message: `Promoted ${c200 + c300 + c400 + (includeGraduates ? c500 : 0)} students successfully.`,
      promoted: { c200, c300, c400, graduated: includeGraduates ? c500 : 0 }
    });
  } catch (err) {
    next(err);
  }
}

// ── 10, 11, 15. System Settings (Maintenance, Freezes, Auto-Mod, Roles) ──────
async function getAdminSettings(req, res, next) {
  try {
    const settings = await getSystemSettings();
    return res.status(200).json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

async function getPublicSystemStatus(req, res, next) {
  try {
    const settings = await getSystemSettings();
    return res.status(200).json({
      success: true,
      status: {
        maintenanceMode: Boolean(settings.maintenanceMode),
        postingFreeze: Boolean(settings.postingFreeze),
        uploadsFreeze: Boolean(settings.uploadsFreeze),
        signupsFreeze: Boolean(settings.signupsFreeze),
        maintenanceMessage: settings.maintenanceMessage || ''
      }
    });
  } catch (err) {
    next(err);
  }
}

async function updateAdminSettings(req, res, next) {
  try {
    const settings = await getSystemSettings();
    const b = req.body || {};
    if (b.maintenanceMode !== undefined) settings.maintenanceMode = Boolean(b.maintenanceMode);
    if (b.postingFreeze !== undefined) settings.postingFreeze = Boolean(b.postingFreeze);
    if (b.uploadsFreeze !== undefined) settings.uploadsFreeze = Boolean(b.uploadsFreeze);
    if (b.signupsFreeze !== undefined) settings.signupsFreeze = Boolean(b.signupsFreeze);
    if (typeof b.maintenanceMessage === 'string') settings.maintenanceMessage = b.maintenanceMessage.trim().slice(0, 300);
    if (b.automodEnabled !== undefined) settings.automodEnabled = Boolean(b.automodEnabled);
    if (b.blockSpamLinks !== undefined) settings.blockSpamLinks = Boolean(b.blockSpamLinks);
    if (Array.isArray(b.bannedWords)) {
      settings.bannedWords = b.bannedWords
        .map((w) => String(w || '').trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 200);
    }
    if (b.rolePermissions && typeof b.rolePermissions === 'object') {
      settings.rolePermissions = { ...(settings.rolePermissions || {}), ...b.rolePermissions };
    }
    await settings.save();
    await recordAudit({
      actor: req.user._id,
      action: 'system_settings_updated',
      targetType: 'system',
      meta: {
        maintenanceMode: settings.maintenanceMode,
        postingFreeze: settings.postingFreeze,
        uploadsFreeze: settings.uploadsFreeze,
        signupsFreeze: settings.signupsFreeze,
        automodEnabled: settings.automodEnabled
      }
    });
    return res.status(200).json({ success: true, message: 'System settings saved.', settings });
  } catch (err) {
    next(err);
  }
}

// ── 12. Gamification & Leaderboard Moderation ────────────────────────────────
async function getAdminPointsOverview(req, res, next) {
  try {
    const [txs, users] = await Promise.all([
      PointTransaction.find({}).sort({ createdAt: -1 }).limit(100),
      User.find({ isSuspended: { $ne: true } }).select('fullName level department hideFromLeaderboard stats').limit(100)
    ]);
    const totals = new Map();
    for (const tx of txs) {
      const k = String(tx.user);
      totals.set(k, (totals.get(k) || 0) + (Number(tx.points) || 0));
    }
    const leaderboard = users
      .map((u) => ({
        userId: u._id,
        fullName: u.fullName,
        level: u.level,
        department: u.department,
        hideFromLeaderboard: Boolean(u.hideFromLeaderboard),
        points: totals.get(String(u._id)) ?? u.stats?.reputationPoints ?? 0
      }))
      .sort((a, b) => b.points - a.points)
      .slice(0, 50);
    return res.status(200).json({ success: true, leaderboard, availableBadges: BADGES });
  } catch (err) {
    next(err);
  }
}

async function adjustUserPoints(req, res, next) {
  try {
    const { userId, points, reason } = req.body || {};
    const delta = parseInt(points, 10);
    if (!userId || Number.isNaN(delta) || delta === 0) {
      return res.status(400).json({ success: false, message: 'Provide a user and non-zero point amount.' });
    }
    const target = await User.findById(userId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    await PointTransaction.create({
      user: target._id,
      action: delta > 0 ? 'admin_bonus' : 'admin_penalty',
      points: delta,
      reason: String(reason || 'Adjusted by admin').trim()
    });
    await recordAudit({
      actor: req.user._id,
      action: 'points_adjusted_admin',
      targetType: 'user',
      targetId: target._id,
      meta: { delta, reason }
    });
    return res.status(200).json({ success: true, message: `Adjusted ${target.fullName}'s points by ${delta > 0 ? '+' : ''}${delta}.` });
  } catch (err) {
    next(err);
  }
}

async function awardBadgeAdmin(req, res, next) {
  try {
    const { userId, badgeKey } = req.body || {};
    if (!userId || !badgeKey) return res.status(400).json({ success: false, message: 'userId and badgeKey are required.' });
    const exists = await UserBadge.findOne({ user: userId, badge: badgeKey });
    if (!exists) {
      await UserBadge.create({ user: userId, badge: badgeKey });
    }
    await recordAudit({ actor: req.user._id, action: 'badge_awarded_admin', targetType: 'user', targetId: userId, meta: { badgeKey } });
    return res.status(200).json({ success: true, message: 'Badge awarded.' });
  } catch (err) {
    next(err);
  }
}

async function toggleLeaderboardVisibility(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    target.hideFromLeaderboard = !target.hideFromLeaderboard;
    await target.save();
    await recordAudit({
      actor: req.user._id,
      action: 'leaderboard_visibility_toggled',
      targetType: 'user',
      targetId: target._id,
      meta: { hideFromLeaderboard: target.hideFromLeaderboard }
    });
    return res.status(200).json({ success: true, hideFromLeaderboard: target.hideFromLeaderboard });
  } catch (err) {
    next(err);
  }
}

// ── 14. Reported DM Context Viewer ───────────────────────────────────────────
async function getReportContext(req, res, next) {
  try {
    const report = await Report.findById(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

    if (report.contentType === 'message' && report.contentId) {
      const targetMsg = await Message.findById(report.contentId);
      if (!targetMsg) return res.status(200).json({ success: true, report, messages: [] });
      const context = await Message.find({ conversation: targetMsg.conversation })
        .sort({ createdAt: -1 })
        .limit(15);
      return res.status(200).json({
        success: true,
        report,
        targetMessageId: targetMsg._id,
        messages: context.reverse()
      });
    }

    if (report.contentType === 'post' && report.contentId) {
      const post = await Post.findById(report.contentId).populate('author', 'fullName level department');
      return res.status(200).json({ success: true, report, post });
    }

    return res.status(200).json({ success: true, report, messages: [] });
  } catch (err) {
    next(err);
  }
}

// ── 15. Audit Log CSV Export ─────────────────────────────────────────────────
async function exportAuditLogsCsv(req, res, next) {
  try {
    const action = String(req.query.action || '').trim();
    const filter = action && action !== 'all' ? { action } : {};
    const logs = await AuditLog.find(filter)
      .populate('actor', 'fullName email role')
      .sort({ createdAt: -1 })
      .limit(500);

    const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Target Type', 'Target ID', 'Metadata'].map(csvCell).join(',');
    const rows = logs.map((l) =>
      [
        l.createdAt ? new Date(l.createdAt).toISOString() : '',
        l.actor?.fullName || l.actor?.email || 'System',
        l.actor?.role || '',
        l.action || '',
        l.targetType || '',
        l.targetId || '',
        JSON.stringify(l.meta || {})
      ]
        .map(csvCell)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bdpharm-audit-logs.csv"');
    return res.status(200).send([header, ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listAdminPosts,
  deleteAdminPost,
  listAdminComments,
  deleteAdminComment,
  listAdminMaterials,
  toggleVerifyAdminMaterial,
  deleteAdminMaterial,
  warnOrMuteUser,
  unmuteUser,
  getUserWarnings,
  notifyUserDirectly,
  listTrash,
  restoreTrashItem,
  revokeUserSessions,
  adminUpdateUserProfile,
  promoteCohortLevels,
  getAdminSettings,
  getPublicSystemStatus,
  updateAdminSettings,
  getAdminPointsOverview,
  adjustUserPoints,
  awardBadgeAdmin,
  toggleLeaderboardVisibility,
  getReportContext,
  exportAuditLogsCsv
};
