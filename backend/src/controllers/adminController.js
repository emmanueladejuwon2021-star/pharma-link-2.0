const User = require('../models/User');
const VerificationRequest = require('../models/VerificationRequest');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Material = require('../models/Material');
const Announcement = require('../models/Announcement');
const Report = require('../models/Report');
const AuditLog = require('../models/AuditLog');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('./notificationController');
const { USER_ROLES, VERIFICATION_STATUS } = require('@pharmalink/shared');

/**
 * Get Platform Operational Metrics
 * GET /api/admin/metrics
 */
async function getAdminMetrics(req, res, next) {
  try {
    const [
      totalStudents,
      verifiedStudents,
      pendingVerifications,
      totalPosts,
      totalComments,
      totalMaterials,
      totalAnnouncements,
      pendingReports
    ] = await Promise.all([
      User.countDocuments({ isSuspended: { $ne: true } }),
      User.countDocuments({ verificationStatus: VERIFICATION_STATUS.VERIFIED }),
      VerificationRequest.countDocuments({ status: VERIFICATION_STATUS.PENDING }),
      Post.countDocuments({ isDeleted: { $ne: true } }),
      Comment.countDocuments({ isDeleted: { $ne: true } }),
      Material.countDocuments({ isDeleted: { $ne: true } }),
      Announcement.countDocuments({ isPublished: true }),
      Report.countDocuments({ status: 'pending' })
    ]);

    const materialStats = await Material.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: null, totalDownloads: { $sum: '$downloadsCount' }, totalViews: { $sum: '$viewsCount' } } }
    ]);

    const totalDownloads = materialStats[0]?.totalDownloads || 0;
    const totalViews = materialStats[0]?.totalViews || 0;

    return res.status(200).json({
      success: true,
      metrics: {
        totalStudents,
        verifiedStudents,
        verificationRate: totalStudents > 0 ? Math.round((verifiedStudents / totalStudents) * 100) : 0,
        pendingVerifications,
        totalPosts,
        totalComments,
        totalMaterials,
        totalDownloads,
        totalViews,
        totalAnnouncements,
        pendingReports
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get Student Verification Queue
 * GET /api/admin/verifications?status=pending|verified|rejected&level=...
 */
async function getVerificationQueue(req, res, next) {
  try {
    const { status = VERIFICATION_STATUS.PENDING, level } = req.query;

    const query = {};
    if (status) query.status = status;
    if (level) query.level = level;

    const requests = await VerificationRequest.find(query)
      .populate('user', 'fullName email matricNumber level department avatar verificationStatus createdAt')
      .populate('reviewedBy', 'fullName role')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Approve Verification Request
 * POST /api/admin/verifications/:id/approve
 */
async function approveVerification(req, res, next) {
  try {
    const { id } = req.params;
    const adminUser = req.user;

    const verification = await VerificationRequest.findById(id);
    if (!verification) {
      return res.status(404).json({
        success: false,
        message: 'Verification request not found.'
      });
    }

    // Guard 23: Prevent double-reviewing or overriding a completed decision
    if (verification.status !== VERIFICATION_STATUS.PENDING) {
      return res.status(409).json({
        success: false,
        message: `This request has already been reviewed (current status: ${verification.status}). Please refresh the queue.`
      });
    }

    // Guard 24: Check that associated student record still exists
    const student = await User.findById(verification.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Associated student account no longer exists. It may have been deleted.'
      });
    }

    verification.status = VERIFICATION_STATUS.VERIFIED;
    verification.reviewedBy = adminUser._id;
    verification.reviewedAt = new Date();
    verification.rejectionReason = null;
    await verification.save();

    const updateFields = { verificationStatus: VERIFICATION_STATUS.VERIFIED };
    if (verification.department && !student.department) {
      updateFields.department = verification.department;
    }
    if (verification.studentPhotoUrl && !student.avatar) {
      updateFields.avatar = verification.studentPhotoUrl;
    }

    // Update student user record
    await User.findByIdAndUpdate(verification.user, {
      $set: updateFields,
      $inc: { 'stats.reputationPoints': 10 } // Bonus on verification
    });

    await recordAudit({
      actor: adminUser,
      action: 'verification_approved',
      targetType: 'verification',
      targetId: verification._id,
      summary: `Approved verification for ${student.fullName} (${student.matricNumber})`
    }).catch(() => {});

    // Send confirmation notification
    await sendNotification({
      recipient: verification.user,
      sender: adminUser._id,
      type: 'verification_approved',
      message: 'Congratulations! Your UNILAG Pharmacy student verification has been approved.'
    });

    return res.status(200).json({
      success: true,
      message: `Student ${student.fullName} verification approved successfully.`,
      verification
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reject Verification Request
 * POST /api/admin/verifications/:id/reject
 */
async function rejectVerification(req, res, next) {
  try {
    const { id } = req.params;
    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const adminUser = req.user;

    // Guard 22: Require a clear rejection reason so students know what to fix
    if (!rawReason || rawReason.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a clear rejection reason (at least 5 characters) so the student knows what to fix.'
      });
    }

    const verification = await VerificationRequest.findById(id);
    if (!verification) {
      return res.status(404).json({
        success: false,
        message: 'Verification request not found.'
      });
    }

    // Guard 23: Prevent double-reviewing or overriding a completed decision
    if (verification.status !== VERIFICATION_STATUS.PENDING) {
      return res.status(409).json({
        success: false,
        message: `This request has already been reviewed (current status: ${verification.status}). Please refresh the queue.`
      });
    }

    // Guard 24: Check that associated student record still exists
    const student = await User.findById(verification.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Associated student account no longer exists. It may have been deleted.'
      });
    }

    verification.status = VERIFICATION_STATUS.REJECTED;
    verification.rejectionReason = rawReason;
    verification.reviewedBy = adminUser._id;
    verification.reviewedAt = new Date();
    await verification.save();

    await User.findByIdAndUpdate(verification.user, {
      $set: { verificationStatus: VERIFICATION_STATUS.REJECTED }
    });

    await recordAudit({
      actor: adminUser,
      action: 'verification_rejected',
      targetType: 'verification',
      targetId: verification._id,
      summary: `Rejected verification for ${student.fullName} (${student.matricNumber}): ${rawReason}`
    }).catch(() => {});

    await sendNotification({
      recipient: verification.user,
      sender: adminUser._id,
      type: 'verification_rejected',
      message: `Your verification request was rejected: ${rawReason}`
    });

    return res.status(200).json({
      success: true,
      message: 'Verification request marked as rejected.',
      verification
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List Platform Users
 * GET /api/admin/users?role=...&level=...&search=...
 */
async function listUsers(req, res, next) {
  try {
    const {
      role,
      level,
      department,
      verificationStatus,
      isSuspended,
      search,
      page = 1,
      limit = 20
    } = req.query;

    const query = {};
    if (role && role !== 'all') query.role = role;
    if (level && level !== 'all') query.level = level;
    if (department && department !== 'all') query.department = String(department).toUpperCase();
    if (verificationStatus && verificationStatus !== 'all') query.verificationStatus = verificationStatus;
    if (isSuspended === 'true' || isSuspended === 'false') {
      query.isSuspended = isSuspended === 'true';
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: regex }, { matricNumber: regex }, { email: regex }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(parseInt(limit, 10) || 20, 100));
    const skip = (pageNum - 1) * limitNum;

    const [users, total] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      User.countDocuments(query)
    ]);

    return res.status(200).json({
      success: true,
      count: users.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum) || 1
      },
      users: users.map((u) => u.toSafeObject())
    });
  } catch (error) {
    next(error);
  }
}

function isProtectedSuperAdmin(user) {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const superEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  return Boolean(superEmail && String(user.email || '').trim().toLowerCase() === superEmail);
}

/**
 * Update User Role
 * PATCH /api/admin/users/:id/role
 */
async function updateUserRole(req, res, next) {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!Object.values(USER_ROLES).includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Must be one of: ${Object.values(USER_ROLES).join(', ')}`
      });
    }

    const existing = await User.findById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    // Guard 25: Protect Super Admin from demotion
    if (isProtectedSuperAdmin(existing) && role !== USER_ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: 'The Super Admin account cannot be demoted.'
      });
    }

    const user = await User.findByIdAndUpdate(id, { $set: { role } }, { new: true });

    await recordAudit({
      actor: req.user,
      action: 'user_role_updated',
      targetType: 'user',
      targetId: id,
      summary: `Changed ${user.fullName}'s role to ${role}`,
      meta: { role }
    });

    return res.status(200).json({
      success: true,
      message: `User role updated to ${role}.`,
      user: user.toSafeObject()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Toggle User Suspension
 * PATCH /api/admin/users/:id/suspend
 */
async function toggleUserSuspension(req, res, next) {
  try {
    const { id } = req.params;

    if (req.user._id.toString() === id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot suspend your own administrator account.'
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    // Guard 25: Protect Super Admin from suspension
    if (isProtectedSuperAdmin(user)) {
      return res.status(403).json({
        success: false,
        message: 'The Super Admin account cannot be suspended.'
      });
    }

    user.isSuspended = !user.isSuspended;
    await user.save();

    await recordAudit({
      actor: req.user,
      action: user.isSuspended ? 'user_suspended' : 'user_unsuspended',
      targetType: 'user',
      targetId: id,
      summary: `${user.isSuspended ? 'Suspended' : 'Restored'} ${user.fullName}`
    });

    return res.status(200).json({
      success: true,
      message: user.isSuspended ? 'User account suspended.' : 'User account reinstated.',
      isSuspended: user.isSuspended,
      user: user.toSafeObject()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Approve or Reject Verification Requests
 * POST /api/admin/verifications/bulk
 */
async function bulkVerifications(req, res, next) {
  try {
    const { ids, action, reason = '' } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one verification request.' });
    }
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid bulk action. Must be approve or reject.' });
    }

    const uniqueIds = [...new Set(ids.map(String))].slice(0, 50);
    let processed = 0;
    let skipped = 0;

    for (const id of uniqueIds) {
      const verification = await VerificationRequest.findById(id);
      if (!verification || verification.status !== VERIFICATION_STATUS.PENDING) {
        skipped += 1;
        continue;
      }

      verification.status = action === 'approve' ? VERIFICATION_STATUS.VERIFIED : VERIFICATION_STATUS.REJECTED;
      verification.reviewedBy = req.user._id;
      verification.reviewedAt = new Date();
      if (action === 'reject') {
        verification.rejectionReason = String(reason || 'Document could not be verified.').trim().slice(0, 300);
      }
      await verification.save();

      const studentId = verification.user && typeof verification.user === 'object' ? verification.user._id : verification.user;
      if (studentId) {
        await User.findByIdAndUpdate(studentId, {
          $set: { verificationStatus: verification.status }
        });
        await sendNotification({
          recipient: studentId,
          sender: req.user._id,
          type: action === 'approve' ? 'verification_approved' : 'verification_rejected',
          message: action === 'approve'
            ? 'Your UNILAG Pharmacy student verification has been approved!'
            : `Your verification was not approved: ${verification.rejectionReason}`
        });
      }
      processed += 1;
    }

    await recordAudit({
      actor: req.user,
      action: action === 'approve' ? 'verifications_bulk_approved' : 'verifications_bulk_rejected',
      targetType: 'verification',
      summary: `Bulk ${action}: ${processed} processed, ${skipped} skipped`,
      meta: { processed, skipped }
    });

    return res.status(200).json({
      success: true,
      message: `${processed} verification(s) ${action === 'approve' ? 'approved' : 'rejected'}${skipped ? ` (${skipped} skipped)` : ''}.`,
      processed,
      skipped
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve Admin Audit Logs
 * GET /api/admin/audit-logs?action=...&page=1&limit=25
 */
async function getAuditLogs(req, res, next) {
  try {
    const { action, page = 1, limit = 25 } = req.query;
    const query = {};
    if (action && action !== 'all') query.action = action;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(parseInt(limit, 10) || 25, 100));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total] = await Promise.all([
      AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      AuditLog.countDocuments(query)
    ]);

    return res.status(200).json({
      success: true,
      logs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum) || 1
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Send Targeted Broadcast Notification
 * POST /api/admin/broadcast
 */
async function sendBroadcast(req, res, next) {
  try {
    const { message, level = 'All Levels', department = 'all' } = req.body || {};
    const trimmed = typeof message === 'string' ? message.trim() : '';
    if (trimmed.length < 3 || trimmed.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Broadcast message must be between 3 and 500 characters.'
      });
    }

    const query = { isSuspended: { $ne: true } };
    if (level && level !== 'All Levels' && level !== 'all') query.level = level;
    if (department && department !== 'all') query.department = String(department).toUpperCase();

    const recipients = await User.find(query).select('_id');
    let sentCount = 0;
    for (const r of recipients) {
      if (String(r._id) === String(req.user._id)) continue;
      await sendNotification({
        recipient: r._id,
        sender: req.user._id,
        type: 'pans_broadcast',
        message: trimmed
      });
      sentCount += 1;
    }

    await recordAudit({
      actor: req.user,
      action: 'broadcast_sent',
      targetType: 'notification',
      summary: `Sent broadcast to ${sentCount} student(s) (${level}, ${department})`,
      meta: { level, department, sentCount }
    });

    return res.status(200).json({
      success: true,
      message: `Broadcast sent to ${sentCount} student(s).`,
      sentCount
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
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
};
