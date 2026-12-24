const AuditLog = require('../models/AuditLog');

async function recordAudit({ actor, action, targetType = null, targetId = null, summary = '', meta = {} }) {
  try {
    if (!actor || !action) return null;
    const actorId = typeof actor === 'object' ? (actor._id || actor.id) : actor;
    const actorName = typeof actor === 'object' ? (actor.fullName || 'Staff') : 'Staff';
    const actorRole = typeof actor === 'object' ? (actor.role || 'staff') : 'staff';

    let safeMeta = {};
    try {
      const raw = JSON.stringify(meta || {});
      safeMeta = raw.length <= 2000 ? (meta || {}) : { truncated: true };
    } catch {
      safeMeta = {};
    }

    return await AuditLog.create({
      actor: String(actorId),
      actorName,
      actorRole,
      action: String(action),
      targetType: targetType ? String(targetType) : null,
      targetId: targetId ? String(targetId) : null,
      summary: String(summary).slice(0, 300),
      meta: safeMeta
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') console.error('recordAudit failed:', err.message);
    return null;
  }
}

module.exports = { recordAudit };
