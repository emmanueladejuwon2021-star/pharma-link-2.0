const crypto = require('crypto');
const PasswordReset = require('../models/PasswordReset');
const User = require('../models/User');
const SupportTicket = require('../models/SupportTicket');
const AuditLog = require('../models/AuditLog');

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function getBaseOrigin(req) {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/$/, '');
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  if (host) return `${proto}://${host}`;
  return 'https://bdpharm.vercel.app';
}

/**
 * Admin generates a secure, single-use, 1-hour password reset link (WhatsApp-ready)
 * POST /api/admin/password-resets
 * Body: { userId, ticketId? }
 */
async function createPasswordResetLink(req, res, next) {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const ticketId = typeof req.body?.ticketId === 'string' ? req.body.ticketId.trim() : '';

    if (!userId) {
      return res.status(400).json({ success: false, message: 'Target student userId is required.' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    // Revoke any previous unused reset links for this user so only the latest link works
    const existing = await PasswordReset.find({ user: String(targetUser._id) });
    const now = new Date();
    await Promise.all(
      (existing || [])
        .filter((r) => !r.usedAt && !r.revokedAt)
        .map((r) => {
          r.revokedAt = now;
          return r.save();
        })
    );

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);

    await PasswordReset.create({
      user: String(targetUser._id),
      ticketId: ticketId || null,
      tokenHash,
      createdBy: String(req.user._id),
      expiresAt,
      usedAt: null,
      revokedAt: null
    });

    const resetUrl = `${getBaseOrigin(req)}/#reset-password=${encodeURIComponent(rawToken)}`;
    const studentName = targetUser.fullName || 'there';
    const whatsappMessage =
      `Hi ${studentName}, here is your one-time BD-Pharm password reset link.\n\n` +
      `It expires in 1 hour and can only be used once:\n${resetUrl}\n\n` +
      `If you did not request this, please ignore this message.`;

    await AuditLog.create({
      actor: req.user._id,
      action: 'password_reset_link_created',
      targetType: 'User',
      targetId: targetUser._id,
      details: {
        ticketId: ticketId || null,
        expiresAt: expiresAt.toISOString(),
        targetEmail: targetUser.email
      }
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      resetUrl,
      expiresAt,
      whatsappMessage,
      user: {
        _id: targetUser._id,
        fullName: targetUser.fullName,
        email: targetUser.email,
        matricNumber: targetUser.matricNumber
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Validate a one-time reset token before showing the new password form
 * GET /api/auth/reset-password/:token
 */
async function validatePasswordResetToken(req, res, next) {
  try {
    const rawToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
    if (!rawToken || rawToken.length < 20) {
      return res.status(400).json({ valid: false, message: 'Invalid password reset link.' });
    }

    const record = await PasswordReset.findOne({ tokenHash: hashToken(rawToken) });
    if (!record) {
      return res.status(404).json({ valid: false, message: 'This password reset link is invalid.' });
    }
    if (record.usedAt) {
      return res.status(410).json({ valid: false, message: 'This password reset link has already been used.' });
    }
    if (record.revokedAt) {
      return res.status(410).json({ valid: false, message: 'This password reset link was replaced by a newer one.' });
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({ valid: false, message: 'This password reset link has expired. Request a new one from the login screen.' });
    }

    const user = await User.findById(record.user);
    if (!user) {
      return res.status(404).json({ valid: false, message: 'Account no longer exists.' });
    }

    return res.status(200).json({
      valid: true,
      fullName: user.fullName || 'Pharmacy Student',
      expiresAt: record.expiresAt
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Consume a one-time reset token and set a brand-new password
 * POST /api/auth/reset-password/:token
 * Body: { password, confirmPassword }
 */
async function consumePasswordResetToken(req, res, next) {
  try {
    const rawToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;

    if (!rawToken || rawToken.length < 20) {
      return res.status(400).json({ success: false, message: 'Invalid password reset link.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters long.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    const record = await PasswordReset.findOne({ tokenHash: hashToken(rawToken) });
    if (!record) {
      return res.status(404).json({ success: false, message: 'This password reset link is invalid.' });
    }
    if (record.usedAt) {
      return res.status(410).json({ success: false, message: 'This password reset link has already been used.' });
    }
    if (record.revokedAt) {
      return res.status(410).json({ success: false, message: 'This password reset link was replaced by a newer one.' });
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({ success: false, message: 'This password reset link has expired. Please request a new one.' });
    }

    const user = await User.findById(record.user).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    // Update password and atomically mark reset token as used
    user.password = password;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    // Auto-resolve the linked support ticket if one exists
    if (record.ticketId) {
      await SupportTicket.findByIdAndUpdate(record.ticketId, {
        $set: {
          status: 'resolved',
          adminResponse: 'Password reset link was used successfully by the student.'
        }
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: 'Your password has been reset! You can now sign in with your new password.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List recent password reset links (metadata only — never returns raw tokens or hashes)
 * GET /api/admin/password-resets
 */
async function listPasswordResetLinks(req, res, next) {
  try {
    const records = await PasswordReset.find().sort({ createdAt: -1 }).limit(30);
    const now = Date.now();
    const items = await Promise.all(
      (records || []).map(async (r) => {
        const u = await User.findById(r.user).catch(() => null);
        let status = 'active';
        if (r.usedAt) status = 'used';
        else if (r.revokedAt) status = 'revoked';
        else if (new Date(r.expiresAt).getTime() < now) status = 'expired';
        return {
          _id: r._id,
          userId: r.user,
          userName: u?.fullName || 'Unknown Student',
          userEmail: u?.email || '',
          ticketId: r.ticketId || null,
          status,
          expiresAt: r.expiresAt,
          usedAt: r.usedAt || null,
          revokedAt: r.revokedAt || null,
          createdAt: r.createdAt
        };
      })
    );
    return res.status(200).json({ success: true, resets: items });
  } catch (error) {
    next(error);
  }
}

/**
 * Revoke an active unused password reset link
 * POST /api/admin/password-resets/:id/revoke
 */
async function revokePasswordResetLink(req, res, next) {
  try {
    const record = await PasswordReset.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Reset link record not found.' });
    }
    if (record.usedAt) {
      return res.status(409).json({ success: false, message: 'This link has already been used.' });
    }
    record.revokedAt = new Date();
    await record.save();

    await AuditLog.create({
      actor: req.user._id,
      action: 'password_reset_link_revoked',
      targetType: 'User',
      targetId: record.user,
      details: { resetId: record._id }
    }).catch(() => {});

    return res.status(200).json({ success: true, message: 'Password reset link revoked.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPasswordResetLink,
  listPasswordResetLinks,
  revokePasswordResetLink,
  validatePasswordResetToken,
  consumePasswordResetToken
};
