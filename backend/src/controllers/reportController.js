const Report = require('../models/Report');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Material = require('../models/Material');
const User = require('../models/User');
const { recordAudit } = require('../services/auditService');
const {
  isValidReportContentType,
  isValidReportReason
} = require('@pharmalink/shared');

/**
 * Submit content violation report
 * POST /api/reports
 */
async function createReport(req, res, next) {
  try {
    const user = req.user;

    // Strict boundary: Only verified pharmacy students can submit reports
    if (
      user.verificationStatus !== 'verified' &&
      user.role !== 'admin' &&
      user.role !== 'moderator'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access restricted to verified UNILAG Pharmacy students.'
      });
    }

    const { contentType, contentId, reason, description = '' } = req.body;

    if (!isValidReportContentType(contentType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contentType. Must be one of: post, comment, material, user, message.'
      });
    }

    if (!contentId) {
      return res.status(400).json({
        success: false,
        message: 'contentId is required.'
      });
    }

    if (!isValidReportReason(reason)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report reason.'
      });
    }

    // Verify existence of target entity
    if (contentType === 'post') {
      const exists = await Post.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target post not found.' });
    } else if (contentType === 'comment') {
      const exists = await Comment.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target comment not found.' });
    } else if (contentType === 'material') {
      const exists = await Material.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target material not found.' });
    } else if (contentType === 'user') {
      const exists = await User.findById(contentId);
      if (!exists) return res.status(404).json({ success: false, message: 'Target student not found.' });
    } else if (contentType === 'message') {
      const Message = require('../models/Message');
      const exists = await Message.findById(contentId);
      if (!exists) return res.status(404).json({ success: false, message: 'Target message not found.' });
    }

    // Check for existing pending report by same reporter
    const existing = await Report.findOne({
      reporter: user._id,
      contentId,
      status: 'pending'
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You have already submitted a report for this content that is currently pending review.'
      });
    }

    const report = new Report({
      reporter: user._id,
      contentType,
      contentId,
      reason,
      description: description.trim()
    });

    await report.save();

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully. Our moderation team will review it.',
      report: report.toSafeReport()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve Reports for Moderation Review Queue
 * GET /api/reports?status=pending|resolved|dismissed&contentType=...
 */
async function getReports(req, res, next) {
  try {
    const { status = 'pending', contentType } = req.query;

    const query = {};
    if (status) query.status = status;
    if (contentType) query.contentType = contentType;

    const reports = await Report.find(query)
      .populate('reporter', 'fullName matricNumber level department role avatar')
      .populate('resolvedBy', 'fullName role')
      .sort({ createdAt: -1 });

    const enriched = await Promise.all(
      reports.map(async (r) => {
        const safe = r.toSafeReport();
        let targetPreview = '[Content unavailable]';
        try {
          if (r.contentType === 'post') {
            const p = await Post.findById(r.contentId);
            targetPreview = !p || p.isDeleted ? '[Deleted post]' : `${p.title ? `${p.title}: ` : ''}${String(p.content || '').slice(0, 160)}`;
          } else if (r.contentType === 'comment') {
            const c = await Comment.findById(r.contentId);
            targetPreview = !c || c.isDeleted ? '[Deleted comment]' : String(c.content || '').slice(0, 160);
          } else if (r.contentType === 'material') {
            const m = await Material.findById(r.contentId);
            targetPreview = !m || m.isDeleted ? '[Deleted material]' : `${m.courseCode || ''} — ${m.title || ''}`.trim();
          } else if (r.contentType === 'user') {
            const u = await User.findById(r.contentId);
            targetPreview = !u ? '[Deleted user]' : `${u.fullName} (${u.level || ''} • ${u.matricNumber || ''})`;
          }
        } catch {
          targetPreview = '[Preview unavailable]';
        }
        safe.targetPreview = targetPreview;
        return safe;
      })
    );

    return res.status(200).json({
      success: true,
      count: enriched.length,
      reports: enriched
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Resolve or Dismiss a Moderation Report
 * PATCH /api/reports/:id/resolve
 */
async function resolveReport(req, res, next) {
  try {
    const { id } = req.params;
    const {
      status = 'resolved',
      resolutionAction = 'none',
      resolutionNotes = ''
    } = req.body;

    const moderator = req.user;

    const report = await Report.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found.'
      });
    }

    report.status = status;
    report.resolutionAction = resolutionAction;
    report.resolutionNotes = resolutionNotes.trim();
    report.resolvedBy = moderator._id;
    report.resolvedAt = new Date();

    // Execute enforcement actions if content removal or suspension selected
    if (resolutionAction === 'content_removed') {
      if (report.contentType === 'post') {
        const removedPost = await Post.findOneAndUpdate(
          { _id: report.contentId, isDeleted: false },
          { $set: { isDeleted: true } }
        );
        if (removedPost) {
          const authorId = removedPost.author && typeof removedPost.author === 'object' ? removedPost.author._id : removedPost.author;
          const authorDoc = authorId ? await User.findById(authorId) : null;
          if (authorDoc) {
            await User.findByIdAndUpdate(authorId, {
              $set: { 'stats.postsCount': Math.max(0, (Number(authorDoc.stats?.postsCount) || 0) - 1) }
            });
          }
        }
      } else if (report.contentType === 'comment') {
        const removedComment = await Comment.findOneAndUpdate(
          { _id: report.contentId, isDeleted: false },
          { $set: { isDeleted: true } }
        );
        if (removedComment) {
          const parentPost = removedComment.post ? await Post.findById(removedComment.post) : null;
          if (parentPost) {
            await Post.findByIdAndUpdate(removedComment.post, {
              $set: { repliesCount: Math.max(0, (Number(parentPost.repliesCount) || 0) - 1) }
            });
          }
        }
      } else if (report.contentType === 'material') {
        const removedMaterial = await Material.findOneAndUpdate(
          { _id: report.contentId, isDeleted: false },
          { $set: { isDeleted: true } }
        );
        if (removedMaterial) {
          const uploaderId = removedMaterial.uploader && typeof removedMaterial.uploader === 'object' ? removedMaterial.uploader._id : removedMaterial.uploader;
          const uploaderDoc = uploaderId ? await User.findById(uploaderId) : null;
          if (uploaderDoc) {
            await User.findByIdAndUpdate(uploaderId, {
              $set: { 'stats.materialsCount': Math.max(0, (Number(uploaderDoc.stats?.materialsCount) || 0) - 1) }
            });
          }
        }
      }
    } else if (resolutionAction === 'user_suspended') {
      if (report.contentType === 'user') {
        await User.findByIdAndUpdate(report.contentId, { $set: { isSuspended: true } });
      }
    }

    await report.save();

    await recordAudit({
      actor: moderator,
      action: `report_${status}`,
      targetType: report.contentType,
      targetId: report.contentId,
      summary: `Report ${status} (${resolutionAction}) on ${report.contentType}`
    });

    return res.status(200).json({
      success: true,
      message: `Report marked as ${status}.`,
      report: report.toSafeReport()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Resolve or Dismiss Reports
 * POST /api/reports/bulk
 */
async function bulkResolveReports(req, res, next) {
  try {
    const { ids, status = 'dismissed', resolutionAction = 'none' } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one report.' });
    }
    const uniqueIds = [...new Set(ids.map(String))].slice(0, 50);
    let processed = 0;
    let skipped = 0;

    for (const id of uniqueIds) {
      const report = await Report.findById(id);
      if (!report || report.status !== 'pending') {
        skipped += 1;
        continue;
      }
      report.status = status;
      report.resolutionAction = resolutionAction;
      report.resolvedBy = req.user._id;
      report.resolvedAt = new Date();
      if (resolutionAction === 'content_removed') {
        if (report.contentType === 'post') {
          await Post.findOneAndUpdate({ _id: report.contentId, isDeleted: false }, { $set: { isDeleted: true } });
        } else if (report.contentType === 'comment') {
          await Comment.findOneAndUpdate({ _id: report.contentId, isDeleted: false }, { $set: { isDeleted: true } });
        } else if (report.contentType === 'material') {
          await Material.findOneAndUpdate({ _id: report.contentId, isDeleted: false }, { $set: { isDeleted: true } });
        }
      }
      await report.save();
      processed += 1;
    }

    await recordAudit({
      actor: req.user,
      action: 'reports_bulk_resolved',
      targetType: 'report',
      summary: `Bulk ${status} (${resolutionAction}): ${processed} processed, ${skipped} skipped`,
      meta: { processed, skipped }
    });

    return res.status(200).json({
      success: true,
      message: `${processed} report(s) updated${skipped ? ` (${skipped} skipped)` : ''}.`,
      processed,
      skipped
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createReport,
  getReports,
  resolveReport,
  bulkResolveReports
};
