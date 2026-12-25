const crypto = require('crypto');
const AdminInvite = require('../models/AdminInvite');
const User = require('../models/User');
const { generateToken } = require('../utils/token');
const { recordAudit } = require('../services/auditService');
const {
  VERIFICATION_STATUS,
  isValidUnilagEmail,
  isValidMatricNumber,
  isValidLevel,
  normalizeFullName,
  isValidFullName
} = require('@pharmalink/shared');

const ALLOWED_INVITE_ROLES = ['moderator', 'admin'];
const ALLOWED_EXPIRY_HOURS = [1, 12, 24, 48, 168];
const MAX_ACTIVE_INVITES = 25;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{24,128}$/;

// In-process mutex per token hash to guard against simultaneous double-redemption
const redeemingHashes = new Set();

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function sanitizeLabel(label) {
  if (typeof label !== 'string') return '';
  return label.trim().replace(/\s+/g, ' ').slice(0, 80);
}

function buildPublicBaseUrl(req) {
  const configured = String(process.env.CLIENT_URL || process.env.URL || '').trim().replace(/\/$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const origin = String(req.headers.origin || '').trim().replace(/\/$/, '');
  if (origin && /^https?:\/\//i.test(origin)) return origin;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'bdpharm.vercel.app').split(',')[0].trim();
  return `${proto}://${host}`;
}

function safeInviteView(invite) {
  if (!invite) return null;
  const obj = typeof invite.toObject === 'function' ? invite.toObject() : { ...invite };
  const now = Date.now();
  const expiresAtMs = new Date(obj.expiresAt).getTime();
  let effectiveStatus = obj.status || 'active';
  if (effectiveStatus === 'active' && Number.isFinite(expiresAtMs) && now > expiresAtMs) {
    effectiveStatus = 'expired';
  }
  return {
    _id: obj._id,
    role: obj.role,
    label: obj.label || '',
    status: effectiveStatus,
    expiresAt: obj.expiresAt,
    createdAt: obj.createdAt,
    createdByName: obj.createdByName || 'Admin',
    usedAt: obj.usedAt || null,
    usedByName: obj.usedByName || null,
    usedByEmail: obj.usedByEmail || null,
    revokedAt: obj.revokedAt || null
  };
}

/**
 * Create a cryptographically strong, single-use admin invite link
 * POST /api/admin/invites
 */
async function createInvite(req, res, next) {
  try {
    const role = String(req.body?.role || 'moderator').trim().toLowerCase();
    const rawExpiry = Number(req.body?.expiresInHours ?? 24);
    const label = sanitizeLabel(req.body?.label);

    // Guard 12: Role allowlist (only moderator or admin)
    if (!ALLOWED_INVITE_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invite role. Must be "moderator" or "admin".'
      });
    }

    // Guard 13: Only full admins (or Super Admin) can issue invites
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can generate admin invite links.'
      });
    }

    // Guard 15: Allowed expiry durations
    const expiresInHours = ALLOWED_EXPIRY_HOURS.includes(rawExpiry) ? rawExpiry : 24;

    // Guard 14: Cap active unused invites
    const allActive = await AdminInvite.find({ status: 'active' });
    const now = Date.now();
    const liveActiveCount = allActive.filter((inv) => new Date(inv.expiresAt).getTime() > now).length;
    if (liveActiveCount >= MAX_ACTIVE_INVITES) {
      return res.status(429).json({
        success: false,
        message: `Maximum of ${MAX_ACTIVE_INVITES} active invite links reached. Revoke unused invites before creating more.`
      });
    }

    // Guard 1 & 2: 256-bit random token, only SHA-256 hash saved in DB
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(now + expiresInHours * 60 * 60 * 1000);

    const invite = await AdminInvite.create({
      tokenHash,
      role,
      label,
      status: 'active',
      createdBy: req.user._id,
      createdByName: req.user.fullName || 'Super Admin',
      expiresAt,
      usedAt: null,
      usedBy: null,
      usedByName: null,
      usedByEmail: null,
      revokedAt: null
    });

    await recordAudit({
      actor: req.user,
      action: 'admin_invite_created',
      targetType: 'admin_invite',
      targetId: invite._id,
      summary: `Created one-time ${role} invite${label ? ` (${label})` : ''}, expires in ${expiresInHours}h`
    }).catch(() => {});

    const baseUrl = buildPublicBaseUrl(req);
    const inviteUrl = `${baseUrl}/#admin-invite=${rawToken}`;

    return res.status(201).json({
      success: true,
      message: 'One-time invite link created. Share it securely — it works only once.',
      invite: safeInviteView(invite),
      inviteUrl
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all admin invite links (hashes never exposed)
 * GET /api/admin/invites
 */
async function listInvites(req, res, next) {
  try {
    const invites = await AdminInvite.find({}).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      invites: invites.map(safeInviteView)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Revoke an unused active invite link immediately
 * POST /api/admin/invites/:id/revoke
 */
async function revokeInvite(req, res, next) {
  try {
    const { id } = req.params;
    const invite = await AdminInvite.findById(id);
    if (!invite) {
      return res.status(404).json({ success: false, message: 'Invite link not found.' });
    }
    if (invite.status === 'used') {
      return res.status(409).json({
        success: false,
        message: 'This invite link has already been used and cannot be revoked.'
      });
    }
    if (invite.status === 'revoked') {
      return res.status(400).json({ success: false, message: 'This invite link is already revoked.' });
    }

    invite.status = 'revoked';
    invite.revokedAt = new Date();
    invite.revokedBy = req.user._id;
    await invite.save();

    await recordAudit({
      actor: req.user,
      action: 'admin_invite_revoked',
      targetType: 'admin_invite',
      targetId: invite._id,
      summary: `Revoked ${invite.role} invite${invite.label ? ` (${invite.label})` : ''}`
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: 'Invite link revoked.',
      invite: safeInviteView(invite)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Read-only invite validation (does NOT consume token — safe for link previews!)
 * GET /api/admin/invites/validate/:token
 */
async function validateInvite(req, res, next) {
  try {
    const rawToken = String(req.params?.token || '').trim();
    if (!TOKEN_REGEX.test(rawToken)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invite link format.'
      });
    }

    const tokenHash = hashToken(rawToken);
    const invite = await AdminInvite.findOne({ tokenHash });
    if (!invite) {
      return res.status(404).json({
        success: false,
        message: 'This invite link is invalid or no longer exists.'
      });
    }
    if (invite.status === 'used' || invite.usedAt) {
      return res.status(410).json({
        success: false,
        message: 'This invite link has already been used.'
      });
    }
    if (invite.status === 'revoked') {
      return res.status(410).json({
        success: false,
        message: 'This invite link was revoked by an administrator.'
      });
    }
    if (Date.now() > new Date(invite.expiresAt).getTime()) {
      return res.status(410).json({
        success: false,
        message: 'This invite link has expired. Please request a new one.'
      });
    }

    return res.status(200).json({
      success: true,
      invite: {
        role: invite.role,
        label: invite.label || '',
        expiresAt: invite.expiresAt,
        createdByName: invite.createdByName || 'Super Admin'
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Redeem a single-use invite link (create new admin OR upgrade existing account)
 * POST /api/admin/invites/redeem
 */
async function redeemInvite(req, res, next) {
  const rawToken = String(req.body?.token || '').trim();
  const mode = String(req.body?.mode || 'register').trim().toLowerCase();

  // Guard 11: Strict token format check
  if (!TOKEN_REGEX.test(rawToken)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid invite link format.'
    });
  }

  const tokenHash = hashToken(rawToken);

  // Guard 6: Prevent concurrent double-redemption
  if (redeemingHashes.has(tokenHash)) {
    return res.status(409).json({
      success: false,
      message: 'This invite link is already being processed. Please wait a moment.'
    });
  }

  redeemingHashes.add(tokenHash);
  let createdUserId = null;

  try {
    const invite = await AdminInvite.findOne({ tokenHash });
    if (!invite) {
      return res.status(404).json({
        success: false,
        message: 'This invite link is invalid or no longer exists.'
      });
    }

    // Guards 5, 7, 8: Enforce unused, non-revoked, non-expired
    if (invite.status === 'used' || invite.usedAt) {
      return res.status(410).json({
        success: false,
        message: 'This invite link has already been used.'
      });
    }
    if (invite.status === 'revoked') {
      return res.status(410).json({
        success: false,
        message: 'This invite link was revoked by an administrator.'
      });
    }
    if (Date.now() > new Date(invite.expiresAt).getTime()) {
      return res.status(410).json({
        success: false,
        message: 'This invite link has expired. Please request a new one.'
      });
    }

    let targetUser = null;

    if (mode === 'existing') {
      const identifier = String(req.body?.identifier || '').trim();
      const password = String(req.body?.password || '');

      if (!identifier || !password) {
        return res.status(400).json({
          success: false,
          message: 'Please enter your email/matric number and password.'
        });
      }

      const existingUser = await User.findOne({
        $or: [
          { email: identifier.toLowerCase() },
          { matricNumber: identifier }
        ]
      }).select('+password');

      if (!existingUser) {
        return res.status(401).json({
          success: false,
          message: 'Account not found or invalid password.'
        });
      }

      // Guard 18: Do not consume invite on wrong password
      const isMatch = await existingUser.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Account not found or invalid password.'
        });
      }

      // Guard 20: Block suspended accounts from redeeming invites
      if (existingUser.isSuspended) {
        return res.status(403).json({
          success: false,
          message: 'Suspended accounts cannot accept admin invites.'
        });
      }

      // Guard 19: Prevent accidental downgrade of existing admin/super-admin
      if (existingUser.isSuperAdmin || (existingUser.role === 'admin' && invite.role !== 'admin')) {
        return res.status(409).json({
          success: false,
          message: 'This account already has equal or higher admin privileges.'
        });
      }

      existingUser.role = invite.role;
      existingUser.verificationStatus = VERIFICATION_STATUS.VERIFIED;
      await existingUser.save({ validateBeforeSave: false });
      targetUser = existingUser;
    } else if (mode === 'register') {
      const { fullName, email, matricNumber, level, password, confirmPassword } = req.body || {};

      // Guard 22: Full validation WITHOUT consuming invite on error
      const cleanFullName = normalizeFullName(fullName);
      if (!isValidFullName(cleanFullName)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter your full name (first and last name, letters only).'
        });
      }

      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!isValidUnilagEmail(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Please use a valid UNILAG email (@live.unilag.edu.ng or @unilag.edu.ng).'
        });
      }

      const cleanMatric = String(matricNumber || '').trim();
      if (!isValidMatricNumber(cleanMatric)) {
        return res.status(400).json({
          success: false,
          message: 'Matric number must be exactly 9 digits.'
        });
      }

      if (!isValidLevel(level)) {
        return res.status(400).json({
          success: false,
          message: 'Academic level must be 200L, 300L, 400L, or 500L.'
        });
      }

      if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 8 characters long.'
        });
      }
      if (confirmPassword !== undefined && password !== confirmPassword) {
        return res.status(400).json({
          success: false,
          message: 'Passwords do not match.'
        });
      }

      // Guard 16: Duplicate email check (invite stays active!)
      const existingEmail = await User.findOne({ email: cleanEmail });
      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email already exists. Switch to "Upgrade Existing Account" to accept this invite.'
        });
      }

      // Guard 17: Duplicate matric check (invite stays active!)
      const existingMatric = await User.findOne({ matricNumber: cleanMatric });
      if (existingMatric) {
        return res.status(409).json({
          success: false,
          message: 'An account with this matric number already exists. Switch to "Upgrade Existing Account" to accept this invite.'
        });
      }

      // Guard 27: Auto-verify invited admin so they bypass the waiting list
      const newUser = new User({
        fullName: cleanFullName,
        email: cleanEmail,
        matricNumber: cleanMatric,
        level,
        password,
        role: invite.role,
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
        isSuspended: false
      });
      await newUser.save();
      createdUserId = newUser._id;
      targetUser = newUser;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid redemption mode. Must be "register" or "existing".'
      });
    }

    // Consume the invite single-use atomically
    invite.status = 'used';
    invite.usedAt = new Date();
    invite.usedBy = targetUser._id;
    invite.usedByName = targetUser.fullName;
    invite.usedByEmail = targetUser.email;
    await invite.save();

    await recordAudit({
      actor: targetUser,
      action: 'admin_invite_redeemed',
      targetType: 'admin_invite',
      targetId: invite._id,
      summary: `${targetUser.fullName} redeemed one-time ${invite.role} invite${invite.label ? ` (${invite.label})` : ''}`
    }).catch(() => {});

    const jwtToken = generateToken(targetUser);

    return res.status(200).json({
      success: true,
      message: `Welcome! Your account now has ${invite.role} access.`,
      token: jwtToken,
      user: targetUser.toSafeObject()
    });
  } catch (error) {
    // Guard 21: Roll back newly created user if invite consumption failed
    if (createdUserId) {
      try {
        await User.findByIdAndDelete(createdUserId);
      } catch (_) {}
    }
    next(error);
  } finally {
    redeemingHashes.delete(tokenHash);
  }
}

module.exports = {
  createInvite,
  listInvites,
  revokeInvite,
  validateInvite,
  redeemInvite
};
