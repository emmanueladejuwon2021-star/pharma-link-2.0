const { awardPoints } = require('../services/pointsService');
const { sendNotification } = require('./notificationController');
const Comment = require('../models/Comment');
const Post = require('../models/Post');
const User = require('../models/User');
const Like = require('../models/Like');

/**
 * Add a comment or reply to a post
 * POST /api/posts/:postId/comments
 */
async function createComment(req, res, next) {
  try {
    const { postId } = req.params;
    const user = req.user;

    // Strict boundary: verified UNILAG students only can participate in discussions
    if (user.verificationStatus !== 'verified' && user.role !== 'admin' && user.role !== 'moderator') {
      return res.status(403).json({
        success: false,
        message: 'Student verification required to comment on discussions.'
      });
    }

    const post = await Post.findOne({ _id: postId, isDeleted: false });
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Parent post not found.'
      });
    }

    const { content, parentCommentId } = req.body;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Comment content cannot be empty.'
      });
    }

    if (content.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Comment cannot exceed 1000 characters.'
      });
    }

    let parentComment = null;
    if (parentCommentId) {
      const parent = await Comment.findOne({ _id: parentCommentId, post: postId, isDeleted: false });
      if (!parent) {
        return res.status(404).json({
          success: false,
          message: 'Parent comment not found.'
        });
      }
      parentComment = parent._id;
    }

    const comment = new Comment({
      author: user._id,
      post: postId,
      parentComment,
      content: content.trim()
    });

    await comment.save();

    // Increment replies count on post
    await Post.findByIdAndUpdate(postId, {
      $inc: { repliesCount: 1 }
    });

    // Reward author with 2 discussion reputation points
    await User.findByIdAndUpdate(user._id, {
      $inc: { 'stats.reputationPoints': 2 }
    });

    await awardPoints(user._id, 'comment_created', { targetId: comment._id });

    // Notify parent comment author (reply) and post author (comment), avoiding self/duplicate alerts
    const actorName = user.fullName || 'A classmate';
    let notifiedParentAuthorId = null;
    if (parentComment) {
      const parentDoc = await Comment.findById(parentComment);
      if (parentDoc && String(parentDoc.author) !== String(user._id)) {
        notifiedParentAuthorId = String(parentDoc.author);
        await sendNotification({
          recipient: parentDoc.author,
          sender: user._id,
          type: 'reply',
          message: `${actorName} replied to your comment.`,
          post: post._id
        });
      }
    }
    const postAuthorId = post.author && typeof post.author === 'object' ? post.author._id : post.author;
    if (postAuthorId && String(postAuthorId) !== String(user._id) && String(postAuthorId) !== notifiedParentAuthorId) {
      await sendNotification({
        recipient: postAuthorId,
        sender: user._id,
        type: 'comment',
        message: `${actorName} commented on your post.`,
        post: post._id
      });
    }

    await comment.populate('author', 'fullName level department verificationStatus role avatar');

    return res.status(201).json({
      success: true,
      message: 'Comment posted successfully.',
      comment: comment.toSafeComment(user._id)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve threaded comments for a post
 * GET /api/posts/:postId/comments
 */
async function getComments(req, res, next) {
  try {
    const { postId } = req.params;

    const post = await Post.findOne({ _id: postId, isDeleted: false });
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const comments = await Comment.find({ post: postId })
      .sort({ createdAt: 1 })
      .populate('author', 'fullName level department verificationStatus role avatar');

    const currentUserId = req.user ? req.user._id : null;
    let likedCommentIds = new Set();
    if (currentUserId && comments.length > 0) {
      const commentIds = comments.map((c) => c._id);
      const likes = await Like.find({
        user: currentUserId,
        targetType: 'Comment',
        targetId: { $in: commentIds }
      }).select('targetId');
      likedCommentIds = new Set(likes.map((l) => l.targetId.toString()));
    }

    const safeComments = comments.map((c) => {
      const safe = c.toSafeComment(currentUserId);
      safe.hasLiked = likedCommentIds.has(c._id.toString());
      return safe;
    });

    // Honest unique view counting (never inflate on repeat comment opens)
    const PostView = require('../models/PostView');
    if (currentUserId) {
      const viewId = `${String(postId)}__${String(currentUserId)}`;
      const existingView = await PostView.findById(viewId) || await PostView.findOne({ post: String(postId), viewer: String(currentUserId) });
      if (!existingView) {
        await PostView.create({ _id: viewId, post: String(postId), viewer: String(currentUserId) }).catch(() => {});
      }
    }
    const viewRows = await PostView.find({ post: String(postId) }).select('viewer');
    const exactViews = new Set(viewRows.map((v) => String(v.viewer))).size;
    if (exactViews !== (Number(post.viewsCount) || 0)) {
      await Post.findByIdAndUpdate(postId, { $set: { viewsCount: exactViews } }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      comments: safeComments,
      count: safeComments.length,
      viewsCount: exactViews
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Edit an existing comment
 * PATCH /api/posts/:postId/comments/:commentId
 */
async function updateComment(req, res, next) {
  try {
    const { postId, commentId } = req.params;
    const user = req.user;

    const comment = await Comment.findOne({ _id: commentId, post: postId, isDeleted: false });
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found.'
      });
    }

    const isAuthor = comment.author.toString() === user._id.toString();
    const isAdmin = user.role === 'admin';

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to edit this comment.'
      });
    }

    const { content } = req.body;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Comment content cannot be empty.'
      });
    }

    if (content.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Comment cannot exceed 1000 characters.'
      });
    }

    comment.content = content.trim();
    comment.isEdited = true;
    comment.editedAt = new Date();

    await comment.save();
    await comment.populate('author', 'fullName level department verificationStatus role avatar');

    return res.status(200).json({
      success: true,
      message: 'Comment updated successfully.',
      comment: comment.toSafeComment(user._id)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Soft delete a comment
 * DELETE /api/posts/:postId/comments/:commentId
 */
async function deleteComment(req, res, next) {
  try {
    const { postId, commentId } = req.params;
    const user = req.user;

    const comment = await Comment.findOne({ _id: commentId, post: postId });
    if (!comment || comment.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found.'
      });
    }

    const isAuthor = comment.author.toString() === user._id.toString();
    const isStaff = ['admin', 'moderator'].includes(user.role);

    if (!isAuthor && !isStaff) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this comment.'
      });
    }

    comment.isDeleted = true;
    await comment.save();

    // Decrement post replies count (clamped >= 0)
    const parentPost = await Post.findById(postId);
    if (parentPost) {
      await Post.findByIdAndUpdate(postId, {
        $set: { repliesCount: Math.max(0, (Number(parentPost.repliesCount) || 0) - 1) }
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Comment deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createComment,
  getComments,
  updateComment,
  deleteComment
};
