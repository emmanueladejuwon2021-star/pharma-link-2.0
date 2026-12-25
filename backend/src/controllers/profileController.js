const isValidId = (id) => typeof id === 'string' && id.trim().length > 0;
const User = require('../models/User');
const Follow = require('../models/Follow');
const {
  ELIGIBLE_LEVELS,
  isValidDepartmentCode,
  isValidLevel
} = require('@pharmalink/shared');

/**
 * Get active student's full profile
 * GET /api/profile/me
 */
async function getMyProfile(req, res, next) {
  try {
    return res.status(200).json({
      success: true,
      user: req.user.toSafeObject()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update active student's profile
 * PATCH /api/profile/me
 */
async function updateMyProfile(req, res, next) {
  try {
    const student = req.user;
    const { bio, department, avatar, interests, phone, socialLinks, privacy } = req.body;

    if (bio !== undefined) {
      if (typeof bio !== 'string' || bio.length > 300) {
        return res.status(400).json({
          success: false,
          message: 'Bio cannot exceed 300 characters.'
        });
      }
      student.bio = bio.trim();
    }

    if (department !== undefined) {
      if (department && !isValidDepartmentCode(department)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid department code. Must be CPH, PCH, PCT, PCG, or PCL.'
        });
      }
      student.department = department ? department.trim().toUpperCase() : null;
    }

    if (avatar !== undefined) {
      student.avatar = typeof avatar === 'string' ? avatar.trim() : '';
    }

    if (interests !== undefined) {
      if (!Array.isArray(interests)) {
        return res.status(400).json({
          success: false,
          message: 'Interests must be an array of topics or skills.'
        });
      }
      student.interests = interests
        .filter((item) => typeof item === 'string' && item.trim().length > 0)
        .slice(0, 10)
        .map((item) => item.trim());
    }

    if (phone !== undefined) {
      student.phone = typeof phone === 'string' ? phone.trim() : '';
    }

    if (socialLinks && typeof socialLinks === 'object') {
      student.socialLinks = {
        linkedin: typeof socialLinks.linkedin === 'string' ? socialLinks.linkedin.trim() : student.socialLinks?.linkedin || '',
        twitter: typeof socialLinks.twitter === 'string' ? socialLinks.twitter.trim() : student.socialLinks?.twitter || '',
        github: typeof socialLinks.github === 'string' ? socialLinks.github.trim() : student.socialLinks?.github || ''
      };
    }

    if (privacy && typeof privacy === 'object') {
      const current = student.privacy || {};
      student.privacy = {
        showEmail: privacy.showEmail !== undefined ? Boolean(privacy.showEmail) : Boolean(current.showEmail),
        showMatricNumber: privacy.showMatricNumber !== undefined ? Boolean(privacy.showMatricNumber) : Boolean(current.showMatricNumber),
        showSocialLinks: privacy.showSocialLinks !== undefined ? Boolean(privacy.showSocialLinks) : current.showSocialLinks !== false,
        showOnlineStatus: privacy.showOnlineStatus !== undefined ? Boolean(privacy.showOnlineStatus) : current.showOnlineStatus !== false,
        showReadReceipts: privacy.showReadReceipts !== undefined ? Boolean(privacy.showReadReceipts) : current.showReadReceipts !== false,
        allowDMs: ['everyone', 'followers', 'nobody'].includes(privacy.allowDMs)
          ? privacy.allowDMs
          : ['everyone', 'followers', 'nobody'].includes(current.allowDMs)
            ? current.allowDMs
            : 'everyone'
      };
    }

    await student.save();

    return res.status(200).json({
      success: true,
      message: 'Student profile updated successfully.',
      user: student.toSafeObject()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get public profile of another student
 * GET /api/profile/:id
 */
async function getUserProfile(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID format.'
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found.'
      });
    }

    const profile = user.toPublicProfile();

    if (req.user) {
      const isFollowing = await Follow.exists({
        follower: req.user._id,
        following: user._id
      });
      profile.isFollowing = Boolean(isFollowing);
    }

    return res.status(200).json({
      success: true,
      profile
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List Student Directory (Browse faculty peers)
 * GET /api/profile/directory/students
 */
async function listStudentDirectory(req, res, next) {
  try {
    const { level, department, search, page = 1, limit = 20 } = req.query;

    const query = {};

    if (level && isValidLevel(level)) {
      query.level = level;
    }

    if (department && isValidDepartmentCode(department)) {
      query.department = department.toUpperCase();
    }

    if (search && search.trim()) {
      const term = search.trim();
      query.$or = [
        { fullName: { $regex: term, $options: 'i' } },
        { matricNumber: { $regex: term, $options: 'i' } }
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [students, total] = await Promise.all([
      User.find(query)
        .sort({ level: 1, fullName: 1 })
        .skip(skip)
        .limit(limitNum),
      User.countDocuments(query)
    ]);

    const publicProfiles = students.map((s) => s.toPublicProfile());

    // Decorate directory entries with isFollowing relative to authenticated student
    if (req.user) {
      const studentIds = students.map((s) => s._id);
      const follows = await Follow.find({
        follower: req.user._id,
        following: { $in: studentIds }
      });
      const followingIds = new Set(follows.map((f) => f.following.toString()));

      publicProfiles.forEach((p) => {
        p.isFollowing = followingIds.has(p._id.toString());
      });
    }

    return res.status(200).json({
      success: true,
      students: publicProfiles,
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
 * Get real past posts, media, or liked posts for a user profile (Twitter/X style)
 * GET /api/profile/:id/posts?tab=posts|media|likes&mediaOnly=true&page=1&limit=20
 */
async function getUserPosts(req, res, next) {
  try {
    const Post = require('../models/Post');
    const Like = require('../models/Like');
    const ReLink = require('../models/ReLink');
    const Bookmark = require('../models/Bookmark');
    const { id } = req.params;
    const rawTab = String(req.query.tab || (req.query.mediaOnly === 'true' ? 'media' : 'posts')).toLowerCase();
    const tab = ['posts', 'media', 'likes'].includes(rawTab) ? rawTab : 'posts';
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 20));

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID format.' });
    }

    const userExists = await User.findById(id);
    if (!userExists) {
      return res.status(404).json({ success: false, message: 'Student profile not found.' });
    }

    let posts = [];
    if (tab === 'likes') {
      const userLikes = await Like.find({ user: id, targetType: 'Post' }).sort({ createdAt: -1 });
      const likedIds = userLikes.map((l) => String(l.targetId));
      if (likedIds.length > 0) {
        const fetched = await Post.find({ _id: { $in: likedIds }, isDeleted: false })
          .populate('author', 'fullName level department verificationStatus role avatar isSuperAdmin');
        const mapById = new Map(fetched.map((p) => [String(p._id), p]));
        posts = likedIds.map((pid) => mapById.get(pid)).filter(Boolean);
      }
    } else {
      posts = await Post.find({ author: id, isDeleted: false })
        .sort({ createdAt: -1 })
        .populate('author', 'fullName level department verificationStatus role avatar isSuperAdmin');

      if (tab === 'media') {
        posts = posts.filter((p) => Array.isArray(p.media) && p.media.length > 0);
      }
    }

    const total = posts.length;
    const slice = posts.slice((pageNum - 1) * limitNum, pageNum * limitNum);
    const postIds = slice.map((p) => p._id);

    let likedSet = new Set();
    let relinkedSet = new Set();
    let bookmarkedSet = new Set();
    if (req.user && postIds.length > 0) {
      const [likes, relinks, bookmarks] = await Promise.all([
        Like.find({ user: req.user._id, targetType: 'Post', targetId: { $in: postIds } }),
        ReLink.find({ user: req.user._id, post: { $in: postIds } }),
        Bookmark.find({ user: req.user._id, post: { $in: postIds } })
      ]);
      likedSet = new Set(likes.map((l) => String(l.targetId)));
      relinkedSet = new Set(relinks.map((r) => String(r.post)));
      bookmarkedSet = new Set(bookmarks.map((b) => String(b.post)));
    }

    const formatted = slice.map((p) => {
      const obj = typeof p.toSafePost === 'function' ? p.toSafePost(req.user?._id) : { ...p };
      const pid = String(obj._id);
      obj.viewsCount = Number(obj.viewsCount) || 0;
      obj.likesCount = Number(obj.likesCount) || 0;
      obj.repliesCount = Number(obj.repliesCount ?? obj.commentsCount) || 0;
      obj.relinksCount = Number(obj.relinksCount) || 0;
      obj.hasLiked = likedSet.has(pid);
      obj.hasReLinked = relinkedSet.has(pid);
      obj.hasBookmarked = bookmarkedSet.has(pid);
      obj.media = Array.isArray(obj.media) ? obj.media : [];
      return obj;
    });

    return res.status(200).json({
      success: true,
      posts: formatted,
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

module.exports = {
  getMyProfile,
  updateMyProfile,
  getUserProfile,
  getUserPosts,
  listStudentDirectory
};
