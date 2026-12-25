const Post = require('../models/Post');
const Material = require('../models/Material');
const User = require('../models/User');
const Course = require('../models/Course');

/**
 * Global Search across Posts, Materials Vault, Courses, and Pharmacy Students
 * GET /api/search?q=...&type=all|posts|materials|courses|students&level=...&department=...
 */
async function globalSearch(req, res, next) {
  try {
    const {
      q = '',
      type = 'all',
      level,
      department,
      limit = 10
    } = req.query;

    const trimmed = q.trim();
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);

    if (!trimmed) {
      return res.status(200).json({
        success: true,
        query: '',
        counts: { total: 0, posts: 0, materials: 0, courses: 0, students: 0 },
        results: { posts: [], materials: [], courses: [], students: [] }
      });
    }

    const bounded = trimmed.slice(0, 120);
    const safeRegex = new RegExp(bounded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const cleanTag = bounded.replace(/^#+/, '').trim();
    const tagRegex = cleanTag
      ? new RegExp(cleanTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      : safeRegex;

    const results = {
      posts: [],
      materials: [],
      courses: [],
      students: []
    };

    // 1. Search Posts
    if (type === 'all' || type === 'posts') {
      const postFilter = {
        isDeleted: { $ne: true },
        $or: [
          { title: safeRegex },
          { content: safeRegex },
          { courseCode: safeRegex },
          { tags: tagRegex },
          { category: safeRegex }
        ]
      };

      if (level) {
        postFilter.level = { $in: [level, 'All Levels'] };
      }
      if (department) {
        postFilter.department = department.toUpperCase();
      }

      results.posts = await Post.find(postFilter)
        .populate('author', 'fullName matricNumber level department avatar verificationStatus role')
        .sort({ createdAt: -1 })
        .limit(parsedLimit);
    }

    // 2. Search Materials Vault
    if (type === 'all' || type === 'materials') {
      const materialFilter = {
        isDeleted: { $ne: true },
        $or: [
          { title: safeRegex },
          { description: safeRegex },
          { courseCode: safeRegex },
          { materialType: safeRegex }
        ]
      };

      if (level) materialFilter.level = level;
      if (department) materialFilter.department = department.toUpperCase();

      results.materials = await Material.find(materialFilter)
        .populate('uploader', 'fullName level department avatar verificationStatus')
        .sort({ downloadsCount: -1, viewsCount: -1, createdAt: -1 })
        .limit(parsedLimit);
    }

    // 3. Search Academic Courses
    if (type === 'all' || type === 'courses') {
      const courseFilter = {
        isActive: { $ne: false },
        $or: [
          { code: safeRegex },
          { title: safeRegex },
          { description: safeRegex }
        ]
      };

      if (level) courseFilter.level = level;
      if (department) courseFilter.department = department.toUpperCase();

      results.courses = await Course.find(courseFilter)
        .sort({ code: 1 })
        .limit(parsedLimit);
    }

    // 4. Search Pharmacy Students Directory
    if (type === 'all' || type === 'students') {
      const studentFilter = {
        isSuspended: { $ne: true },
        $or: [
          { fullName: safeRegex },
          { matricNumber: safeRegex }
        ]
      };

      if (level) studentFilter.level = level;
      if (department) studentFilter.department = department.toUpperCase();

      const matchedStudents = await User.find(studentFilter)
        .sort({ 'stats.reputationPoints': -1, fullName: 1 })
        .limit(parsedLimit);

      results.students = matchedStudents.map((u) => u.toPublicProfile());
    }

    const counts = {
      posts: results.posts.length,
      materials: results.materials.length,
      courses: results.courses.length,
      students: results.students.length,
      total: results.posts.length + results.materials.length + results.courses.length + results.students.length
    };

    return res.status(200).json({
      success: true,
      query: trimmed,
      counts,
      results
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  globalSearch
};
