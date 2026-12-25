const express = require('express');
const {
  getAdminMetrics,
  getVerificationQueue,
  approveVerification,
  rejectVerification,
  bulkVerifications,
  listUsers,
  updateUserRole,
  toggleUserSuspension,
  getAuditLogs,
  sendBroadcast
} = require('../controllers/adminController');
const {
  createInvite,
  listInvites,
  revokeInvite,
  validateInvite,
  redeemInvite
} = require('../controllers/adminInviteController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// Staff metrics & verification review accessible to Admin and Moderator
router.get('/metrics', requireAuth, requireRole('admin', 'moderator'), getAdminMetrics);
router.get('/verifications', requireAuth, requireRole('admin', 'moderator'), getVerificationQueue);
router.post('/verifications/bulk', requireAuth, requireRole('admin', 'moderator'), bulkVerifications);
router.post('/verifications/:id/approve', requireAuth, requireRole('admin', 'moderator'), approveVerification);
router.post('/verifications/:id/reject', requireAuth, requireRole('admin', 'moderator'), rejectVerification);

// User account and role administration (Admin only)
router.get('/users', requireAuth, requireRole('admin', 'moderator'), listUsers);
router.patch('/users/:id/role', requireAuth, requireRole('admin'), updateUserRole);
router.patch('/users/:id/suspend', requireAuth, requireRole('admin'), toggleUserSuspension);

// One-time Admin Invite Links (WhatsApp-ready)
router.get('/invites', requireAuth, requireRole('admin'), listInvites);
router.post('/invites', requireAuth, requireRole('admin'), createInvite);
router.post('/invites/:id/revoke', requireAuth, requireRole('admin'), revokeInvite);
router.get('/invites/validate/:token', authLimiter, validateInvite);
router.post('/invites/redeem', authLimiter, redeemInvite);

const {
  createPasswordResetLink,
  listPasswordResetLinks,
  revokePasswordResetLink
} = require('../controllers/passwordResetController');

// One-time Password Reset Links (WhatsApp-ready)
router.get('/password-resets', requireAuth, requireRole('admin'), listPasswordResetLinks);
router.post('/password-resets', requireAuth, requireRole('admin'), createPasswordResetLink);
router.post('/password-resets/:id/revoke', requireAuth, requireRole('admin'), revokePasswordResetLink);

// Audit logs & targeted broadcast
router.get('/audit-logs', requireAuth, requireRole('admin', 'moderator'), getAuditLogs);
router.post('/broadcast', requireAuth, requireRole('admin'), sendBroadcast);

module.exports = router;
