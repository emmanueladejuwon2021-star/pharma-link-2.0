const { awardPoints } = require('../services/pointsService');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('./notificationController');
const Post = require('../models/Post');
const PostView = require('../models/PostView');
const User = require('../models/User');
const Like = require('../models/Like');
const ReLink = require('../models/ReLink');
const Bookmark = require('../models/Bookmark');
const Follow = require('../models/Follow');
const {
  POST_CATEGORIES,
  POST_AUDIENCE_LEVELS,
  isValidPostCategory,
  isValidPostTargetLevel,
  isValidDepartmentCode,
  isValidCourseCode
} = require('@pharmalink/shared');

const MAX_POST_MEDIA_ITEMS = 4;
const MAX_MEDIA_DATA_CHARS = 3_800_000; // ~2.8MB binary safely under serverless limit

function sanitizePostMedia(rawMedia) {
  if (!Array.isArray(rawMedia)) return [];
  const cleaned = [];
  for (const item of rawMedia.slice(0, MAX_POST_MEDIA_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const type = item.type === 'video' ? 'video' : item.type === 'image' ? 'image' : null;
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!type || !url || url.length > MAX_MEDIA_DATA_CHARS) continue;
    const isHttps = /^https:\/\//i.test(url);
    const isSafeImage = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url);
    const isSafeVideo = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(url);
    if (!isHttps && !(type === 'image' && isSafeImage) && !(type === 'video' && isSafeVideo)) {
      continue;
    }
    cleaned.push({
      type,
      url,
      name: typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '',
      mimeType: typeof item.mimeType === 'string' ? item.mimeType.trim().slice(0, 60) : '',
      size: typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : null
    });
  }
  return cleaned;
}

/**
 * Extract hashtag strings from post text (e.g., "#medicinalchem #pharmacy")
 */
function extractHashtags(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/#[a-zA-Z0-9_]+/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

function normalizeCourseCode(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/^([A-Z]{3})\s*(\d{3})$/, '$1 $2');
}

/**
 * Create a new academic or social discussion post
 * POST /api/posts
 */
async function createPost(req, res, next) {
  try {
    const user = req.user;

    // Strict boundary: verified UNILAG students only can publish
    if (user.verificationStatus !== 'verified' && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Student verification required. Please submit your UNILAG ID to publish posts to the faculty network.'
      });
    }

    const {
      title,
      content,
      category,
      level,
      department,
      courseCode,
      tags,
      isPinned
    } = req.body;

    if (!content || typeof content !== 'string' || content.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Post content is required and must be at least 3 characters long.'
      });
    }

    if (content.trim().length > 3000) {
      return res.status(400).json({
        success: false,
        message: 'Post content cannot exceed 3000 characters.'
      });
    }

    let postCategory = 'Academic Discussion';
    if (category) {
      if (!isValidPostCategory(category)) {
        return res.status(400).json({
          success: false,
          message: `Invalid category. Must be one of: ${POST_CATEGORIES.join(', ')}`
        });
      }
      postCategory = category;
    }

    let targetLevel = 'All Levels';
    if (level) {
      if (!isValidPostTargetLevel(level)) {
        return res.status(400).json({
          success: false,
          message: `Invalid target level. Must be one of: ${POST_AUDIENCE_LEVELS.join(', ')}`
        });
      }
      targetLevel = level;
    }

    let targetDept = null;
    if (department) {
      if (!isValidDepartmentCode(department)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid department code. Must be CPH, PCH, PCT, PCG, or PCL.'
        });
      }
      targetDept = department.trim().toUpperCase();
    }

    let parsedCourse = null;
    if (courseCode && typeof courseCode === 'string' && courseCode.trim()) {
      const normalized = normalizeCourseCode(courseCode);
      if (!isValidCourseCode(normalized)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course code format. Expected format like "PCH 301" or "CPH 402".'
        });
      }
      parsedCourse = normalized;
    }

    // Merge explicitly passed tags with inline hashtags from content
    const inlineTags = extractHashtags(content);
    const explicitTags = Array.isArray(tags)
      ? tags.map((t) => (typeof t === 'string' ? t.replace(/^#/, '').trim().toLowerCase() : '')).filter(Boolean)
      : [];
    const combinedTags = Array.from(new Set([...explicitTags, ...inlineTags])).slice(0, 8);

    // Pinning capability restricted to authorized roles
    const canPin = ['admin', 'moderator', 'pans_exec'].includes(user.role);
    const pinRequested = Boolean(isPinned && canPin);

    const mediaItems = sanitizePostMedia(req.body.media);

    const newPost = new Post({
      author: user._id,
      title: title && typeof title === 'string' ? title.trim() : '',
      content: content.trim(),
      category: postCategory,
      level: targetLevel,
      department: targetDept,
      courseCode: parsedCourse,
      tags: combinedTags,
      media: mediaItems,
      viewsCount: 0,
      isPinned: pinRequested,
      pinnedAt: pinRequested ? new Date() : null,
      pinnedBy: pinRequested ? user._id : null
    });

    await newPost.save();

    // Increment author stats and reputation points
    await User.findByIdAndUpdate(user._id, {
      $inc: {
        'stats.postsCount': 1,
        'stats.reputationPoints': 5
      }
    });

    await awardPoints(user._id, 'post_created', { targetId: newPost._id });

    // Populate author details for immediate client rendering
    await newPost.populate('author', 'fullName level department verificationStatus role avatar matricNumber');

    // Notify followers outside the app via Web Push (non-blocking)
    try {
      const Follow = require('../models/Follow');
      const { sendPushToUsers } = require('../services/pushService');
      const snippet = newPost.content.length > 100
        ? `${newPost.content.slice(0, 97)}...`
        : newPost.content;
      Follow.find({ following: user._id })
        .then((follows) => {
          const followerIds = (follows || [])
            .map((f) => f.follower)
            .filter((fid) => fid && String(fid) !== String(user._id));
          if (followerIds.length === 0) return null;
          return sendPushToUsers(followerIds, {
            title: `New post from ${user.fullName || 'BD-Pharm'}`,
            body: snippet || 'Tap to view the new post on BD-Pharm.',
            url: `/#post/${newPost._id}`,
            tag: `bdpharm-post-${newPost._id}`
          });
        })
        .catch(() => {});
    } catch {
      // Non-blocking
    }

    return res.status(201).json({
      success: true,
      message: 'Post published successfully to BD-Pharm network.',
      post: newPost.toSafePost(user._id)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve public social feed with filtering, pagination, and sorting
 * GET /api/posts
 */
async function getFeed(req, res, next) {
  try {
    const {
      level,
      department,
      category,
      courseCode,
      tag,
      search,
      sort,
      feed,
      page = 1,
      limit = 20
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const query = { isDeleted: false };
    const hiddenAuthors = Array.from(
      new Set([
        ...(Array.isArray(req.user?.blockedUsers) ? req.user.blockedUsers.map(String) : []),
        ...(Array.isArray(req.user?.mutedUsers) ? req.user.mutedUsers.map(String) : [])
      ])
    );
    if (hiddenAuthors.length > 0) {
      query.author = { $nin: hiddenAuthors };
    }
    const andConditions = [];

    // Following-only feed filter (includes posts authored OR re-linked by followed peers)
    const relinkedByMap = new Map();
    let followingSet = null;
    if (feed === 'following') {
      if (!req.user) {
        return res.status(200).json({
          success: true,
          posts: [],
          pagination: { page: pageNum, limit: limitNum, total: 0, totalPages: 1 }
        });
      }
      const follows = await Follow.find({ follower: req.user._id }).select('following');
      const followingIds = follows.map((f) => String(f.following)).filter(Boolean);
      if (followingIds.length === 0) {
        return res.status(200).json({
          success: true,
          posts: [],
          pagination: { page: pageNum, limit: limitNum, total: 0, totalPages: 1 }
        });
      }
      followingSet = new Set(followingIds);
      const peerRelinks = await ReLink.find({ user: { $in: followingIds } })
        .sort({ createdAt: -1 })
        .populate('user', 'fullName level department verificationStatus role');

      const relinkedPostIdsFromPeers = [];
      for (const rl of peerRelinks) {
        const pid = rl.post && typeof rl.post === 'object' ? String(rl.post._id) : String(rl.post);
        if (!pid) continue;
        if (!relinkedByMap.has(pid)) {
          relinkedPostIdsFromPeers.push(pid);
          if (rl.user && typeof rl.user === 'object') {
            relinkedByMap.set(pid, {
              _id: rl.user._id,
              fullName: rl.user.fullName,
              level: rl.user.level,
              department: rl.user.department
            });
          }
        }
      }

      if (relinkedPostIdsFromPeers.length > 0) {
        andConditions.push({
          $or: [
            { author: { $in: followingIds } },
            { _id: { $in: relinkedPostIdsFromPeers } }
          ]
        });
      } else {
        query.author = { $in: followingIds };
      }
    }

    // Target academic level filter
    if (level && level !== 'all' && level !== 'All Levels') {
      andConditions.push({
        $or: [{ level: level }, { level: 'All Levels' }]
      });
    }

    // Department filter
    if (department && department !== 'all') {
      const deptUpper = department.toUpperCase();
      if (isValidDepartmentCode(deptUpper)) {
        query.department = deptUpper;
      }
    }

    // Category filter
    if (category && category !== 'All') {
      if (isValidPostCategory(category)) {
        query.category = category;
      }
    }

    // Course code filter (accepts both "PCH301" and "PCH 301")
    if (courseCode && courseCode.trim()) {
      const compact = courseCode.trim().toUpperCase().replace(/\s+/g, '');
      const spaced = /^([A-Z]{3})(\d{3})$/.test(compact)
        ? compact.replace(/^([A-Z]{3})(\d{3})$/, '$1 $2')
        : courseCode.trim().toUpperCase();
      andConditions.push({
        $or: [{ courseCode: spaced }, { courseCode: compact }]
      });
    }

    // Hashtag filter
    if (tag && tag.trim()) {
      const cleanTag = tag.trim().replace(/^#/, '').toLowerCase();
      query.tags = cleanTag;
    }

    // Keyword search in content, title, or course code (escaped to avoid regex errors)
    if (typeof search === 'string' && search.trim()) {
      const escapedSearch = search.trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedSearch, 'i');
      andConditions.push({
        $or: [{ content: regex }, { title: regex }, { courseCode: regex }]
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Sort order: pinned posts always at top
    const sortConfig = sort === 'popular'
      ? { isPinned: -1, likesCount: -1, repliesCount: -1, createdAt: -1 }
      : { isPinned: -1, createdAt: -1 };

    const [posts, total] = await Promise.all([
      Post.find(query)
        .sort(sortConfig)
        .skip(skip)
        .limit(limitNum)
        .populate('author', 'fullName level department verificationStatus role avatar matricNumber'),
      Post.countDocuments(query)
    ]);

    const currentUserId = req.user ? req.user._id : null;
    let likedPostIds = new Set();
    let relinkedPostIds = new Set();
    let bookmarkedPostIds = new Set();

    if (currentUserId && posts.length > 0) {
      const postIds = posts.map((p) => p._id);
      const [likes, relinks, bookmarks] = await Promise.all([
        Like.find({ user: currentUserId, targetType: 'Post', targetId: { $in: postIds } }).select('targetId'),
        ReLink.find({ user: currentUserId, post: { $in: postIds } }).select('post'),
        Bookmark.find({ user: currentUserId, post: { $in: postIds } }).select('post')
      ]);

      likedPostIds = new Set(likes.map((l) => l.targetId.toString()));
      relinkedPostIds = new Set(relinks.map((r) => r.post.toString()));
      bookmarkedPostIds = new Set(bookmarks.map((b) => b.post.toString()));
    }

    // Compute honest unique viewer counts directly from PostView (self-corrects any past inflation)
    const feedPostIds = posts.map((p) => String(p._id));
    const uniqueViewsByPost = new Map();
    if (feedPostIds.length > 0) {
      const viewRows = await PostView.find({ post: { $in: feedPostIds } }).select('post viewer');
      for (const row of viewRows) {
        const pid = String(row.post);
        if (!uniqueViewsByPost.has(pid)) uniqueViewsByPost.set(pid, new Set());
        uniqueViewsByPost.get(pid).add(String(row.viewer));
      }
    }

    const safePosts = posts.map((p) => {
      const safe = p.toSafePost(currentUserId);
      const pid = p._id.toString();
      safe.hasLiked = likedPostIds.has(pid);
      safe.hasReLinked = relinkedPostIds.has(pid);
      safe.hasBookmarked = bookmarkedPostIds.has(pid);
      const exactViews = uniqueViewsByPost.get(pid)?.size ?? 0;
      safe.viewsCount = exactViews;
      if (exactViews !== (Number(p.viewsCount) || 0)) {
        Post.findByIdAndUpdate(pid, { $set: { viewsCount: exactViews } }).catch(() => {});
      }
      safe.media = Array.isArray(safe.media) ? safe.media : [];
      if (feed === 'following' && relinkedByMap.has(pid)) {
        const authorId = safe.author && typeof safe.author === 'object' ? String(safe.author._id) : String(safe.author);
        if (!followingSet || !followingSet.has(authorId)) {
          safe.relinkedBy = relinkedByMap.get(pid);
        }
      }
      return safe;
    });

    // Personalize "For You" default sort by boosting posts matching student's level/department (keeping pinned on top)
    if (feed !== 'following' && sort !== 'popular' && req.user && (!level || level === 'All Levels') && (!department || department === 'all')) {
      const userLevel = req.user.level;
      const userDept = req.user.department;
      const scorePost = (p) => (p.level === userLevel ? 2 : 0) + (userDept && p.department === userDept ? 1 : 0);
      safePosts.sort((a, b) => {
        const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        const scoreDiff = scorePost(b) - scorePost(a);
        if (scoreDiff !== 0) return scoreDiff;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
    }

    return res.status(200).json({
      success: true,
      posts: safePosts,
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
 * Retrieve single post details by ID
 * GET /api/posts/:id
 */
async function getPostById(req, res, next) {
  try {
    const { id } = req.params;

    const post = await Post.findOne({ _id: id, isDeleted: false })
      .populate('author', 'fullName level department verificationStatus role avatar matricNumber isSuperAdmin');

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const currentUserId = req.user ? req.user._id : null;
    const shouldTrackView = req.query.trackView !== '0' && req.query.trackView !== 'false';
    const { viewsCount: exactViews } = await recordUniquePostView(
      id,
      shouldTrackView ? currentUserId : null
    );

    const safePost = post.toSafePost(currentUserId);
    safePost.viewsCount = exactViews;
    safePost.media = Array.isArray(safePost.media) ? safePost.media : [];

    if (currentUserId) {
      const [like, relink, bookmark] = await Promise.all([
        Like.findOne({ user: currentUserId, targetType: 'Post', targetId: id }),
        ReLink.findOne({ user: currentUserId, post: id }),
        Bookmark.findOne({ user: currentUserId, post: id })
      ]);
      safePost.hasLiked = Boolean(like);
      safePost.hasReLinked = Boolean(relink);
      safePost.hasBookmarked = Boolean(bookmark);
    } else {
      safePost.hasLiked = false;
      safePost.hasReLinked = false;
      safePost.hasBookmarked = false;
    }

    return res.status(200).json({
      success: true,
      post: safePost
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update an existing post
 * PATCH /api/posts/:id
 */
async function updatePost(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const post = await Post.findOne({ _id: id, isDeleted: false });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const isAuthor = post.author.toString() === user._id.toString();
    const isAdmin = user.role === 'admin';

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to edit this post.'
      });
    }

    const { title, content, category, level, department, courseCode, tags, media } = req.body;

    if (media !== undefined) {
      post.media = sanitizePostMedia(media);
    }

    if (content !== undefined) {
      if (typeof content !== 'string' || content.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Post content must be at least 3 characters.'
        });
      }
      if (content.trim().length > 3000) {
        return res.status(400).json({
          success: false,
          message: 'Post content cannot exceed 3000 characters.'
        });
      }
      post.content = content.trim();
    }

    if (title !== undefined) {
      post.title = typeof title === 'string' ? title.trim() : '';
    }

    if (category !== undefined) {
      if (!isValidPostCategory(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid post category.'
        });
      }
      post.category = category;
    }

    if (level !== undefined) {
      if (!isValidPostTargetLevel(level)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid target level.'
        });
      }
      post.level = level;
    }

    if (department !== undefined) {
      if (department && !isValidDepartmentCode(department)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid department code.'
        });
      }
      post.department = department ? department.trim().toUpperCase() : null;
    }

    if (courseCode !== undefined) {
      if (courseCode && typeof courseCode === 'string' && courseCode.trim()) {
        const normalized = normalizeCourseCode(courseCode);
        if (!isValidCourseCode(normalized)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid course code format.'
          });
        }
        post.courseCode = normalized;
      } else {
        post.courseCode = null;
      }
    }

    if (tags !== undefined && Array.isArray(tags)) {
      const explicitTags = tags
        .map((t) => (typeof t === 'string' ? t.replace(/^#/, '').trim().toLowerCase() : ''))
        .filter(Boolean);
      const inlineTags = extractHashtags(post.content);
      post.tags = Array.from(new Set([...explicitTags, ...inlineTags])).slice(0, 8);
    } else if (content !== undefined) {
      const inlineTags = extractHashtags(post.content);
      const existingTags = Array.isArray(post.tags) ? post.tags : [];
      post.tags = Array.from(new Set([...existingTags, ...inlineTags])).slice(0, 8);
    }

    post.isEdited = true;
    post.editedAt = new Date();

    await post.save();
    await post.populate('author', 'fullName level department verificationStatus role avatar matricNumber');

    const safePost = post.toSafePost(user._id);
    const [like, relink, bookmark] = await Promise.all([
      Like.findOne({ user: user._id, targetType: 'Post', targetId: id }),
      ReLink.findOne({ user: user._id, post: id }),
      Bookmark.findOne({ user: user._id, post: id })
    ]);
    safePost.hasLiked = Boolean(like);
    safePost.hasReLinked = Boolean(relink);
    safePost.hasBookmarked = Boolean(bookmark);

    return res.status(200).json({
      success: true,
      message: 'Post updated successfully.',
      post: safePost
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a post (soft delete)
 * DELETE /api/posts/:id
 */
async function deletePost(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const post = await Post.findOne({ _id: id, isDeleted: false });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const isAuthor = post.author.toString() === user._id.toString();
    const isStaff = Boolean(user.isSuperAdmin || ['admin', 'moderator'].includes(user.role));

    if (!isAuthor && !isStaff) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this post.'
      });
    }

    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : '';
    const rawNote = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const fullReason = rawReason
      ? rawNote
        ? `${rawReason} — ${rawNote}`
        : rawReason
      : rawNote || 'Removed by platform administration for violating community guidelines.';

    post.isDeleted = true;
    post.deletedAt = new Date();
    post.deletedBy = user._id;
    if (!isAuthor && isStaff) {
      post.deleteReason = fullReason;
    }
    await post.save();

    // Decrement author post count (prevent negative)
    const authorId = post.author && typeof post.author === 'object' ? post.author._id : post.author;
    const authorDoc = await User.findById(authorId);
    if (authorDoc) {
      const currentCount = Number(authorDoc.stats?.postsCount) || 0;
      await User.findByIdAndUpdate(authorId, {
        $set: { 'stats.postsCount': Math.max(0, currentCount - 1) }
      });
    }

    // Notify poster and log audit entry when removed by admin/super-admin
    if (!isAuthor && isStaff && authorId) {
      const snippet = String(post.title || post.content || 'Your post').trim().slice(0, 60);
      await sendNotification({
        recipient: authorId,
        sender: user._id,
        type: 'post_removed',
        message: `Your post ("${snippet}") was removed by an admin. Reason: ${fullReason}`
      }).catch(() => {});

      await recordAudit({
        actor: user,
        action: 'post_deleted_by_admin',
        targetType: 'post',
        targetId: post._id,
        summary: `Deleted post by ${authorDoc?.fullName || 'student'}: ${fullReason}`,
        meta: { reason: fullReason }
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: !isAuthor && isStaff
        ? 'Post removed and author notified.'
        : 'Post deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Toggle pin status for a post
 * POST /api/posts/:id/pin
 */
async function togglePinPost(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const canPin = ['admin', 'moderator', 'pans_exec'].includes(user.role);
    if (!canPin) {
      return res.status(403).json({
        success: false,
        message: 'Only administrators, moderators, and PANS executives can pin announcements.'
      });
    }

    const post = await Post.findOne({ _id: id, isDeleted: false });
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    post.isPinned = !post.isPinned;
    post.pinnedAt = post.isPinned ? new Date() : null;
    post.pinnedBy = post.isPinned ? user._id : null;

    await post.save();
    await post.populate('author', 'fullName level department verificationStatus role avatar matricNumber');

    return res.status(200).json({
      success: true,
      message: post.isPinned ? 'Post pinned to top of feed.' : 'Post unpinned.',
      post: post.toSafePost(user._id)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Single source of truth for honest, race-proof unique post views.
 * Uses deterministic _id `${postId}__${viewerId}` so concurrent requests
 * can never create duplicate view records, and returns exact unique viewer count.
 */
async function recordUniquePostView(postId, viewerId) {
  const pid = String(postId);
  const vid = viewerId ? String(viewerId) : null;
  let counted = false;

  if (vid) {
    const viewId = `${pid}__${vid}`;
    const existing = (await PostView.findById(viewId)) || (await PostView.findOne({ post: pid, viewer: vid }));
    if (!existing) {
      try {
        await PostView.create({ _id: viewId, post: pid, viewer: vid });
        counted = true;
      } catch (_) {
        // Ignore duplicate key race from concurrent requests
      }
    }
  }

  const allViews = await PostView.find({ post: pid }).select('viewer');
  const uniqueCount = new Set(allViews.map((v) => String(v.viewer))).size;
  await Post.findByIdAndUpdate(pid, { $set: { viewsCount: uniqueCount } }).catch(() => {});
  return { viewsCount: uniqueCount, counted };
}

/**
 * Record an honest unique view for a post (deduplicated per viewer)
 * POST /api/posts/:id/view
 */
async function recordPostView(req, res, next) {
  try {
    const { id } = req.params;
    const viewerId = req.user?._id ? String(req.user._id) : null;
    if (!viewerId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const post = await Post.findOne({ _id: id, isDeleted: false });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const { viewsCount, counted } = await recordUniquePostView(id, viewerId);

    return res.status(200).json({
      success: true,
      counted,
      viewsCount
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPost,
  getFeed,
  getPostById,
  updatePost,
  deletePost,
  togglePinPost,
  recordPostView
};
