const { verifyToken } = require('../utils/token');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Missing or invalid Authorization header.'
      });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (jwtErr) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session token.'
      });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.'
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        success: false,
        message: 'Account has been suspended. Please contact moderation.'
      });
    }

    if (user.tokensRevokedAt && decoded.iat) {
      const revokedSec = Math.floor(new Date(user.tokensRevokedAt).getTime() / 1000);
      if (decoded.iat <= revokedSec) {
        return res.status(401).json({
          success: false,
          message: 'Your session was revoked by an administrator. Please sign in again.'
        });
      }
    }

    req.user = user;
    // Throttled presence heartbeat (max once per 60s per user)
    const lastMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (Date.now() - lastMs > 60 * 1000) {
      User.findByIdAndUpdate(user._id, { $set: { lastActiveAt: new Date() } }).catch(() => {});
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requireNotMuted(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (req.user.role === 'admin' || req.user.isSuperAdmin) {
    return next();
  }
  if (req.user.mutedUntil) {
    const until = new Date(req.user.mutedUntil);
    if (until.getTime() > Date.now()) {
      return res.status(403).json({
        success: false,
        message: `Your account is temporarily muted until ${until.toLocaleString()}.`
      });
    }
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Insufficient privileges for this action.'
      });
    }

    next();
  };
}

function requireVerified(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.'
    });
  }

  // Admin and moderators have elevated permissions
  if (
    req.user.role === 'admin' ||
    req.user.role === 'moderator' ||
    req.user.verificationStatus === 'verified'
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Access restricted to verified UNILAG Pharmacy students.'
  });
}

module.exports = {
  requireAuth,
  requireNotMuted,
  requireRole,
  requireVerified
};
