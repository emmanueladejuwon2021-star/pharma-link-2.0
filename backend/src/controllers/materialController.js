const { awardPoints } = require('../services/pointsService');
const { uploadFile, deleteFile } = require('../services/storageService');
const Material = require('../models/Material');
const User = require('../models/User');
const {
  MATERIAL_TYPES,
  isValidCourseCode,
  isValidDepartmentCode,
  isValidLevel,
  isValidSemester,
  isValidMaterialType,
  isValidAcademicSession
} = require('@pharmalink/shared');

const ALLOWED_SOURCE_TYPES = new Set(['official', 'unofficial']);

function isSafeMaterialUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getEffectiveSourceType(doc) {
  if (doc.sourceType === 'official' || doc.sourceType === 'unofficial') {
    return doc.sourceType;
  }
  return doc.isVerifiedOfficial ? 'official' : 'unofficial';
}

/**
 * Upload a new academic material to the Materials Vault
 * POST /api/materials
 */
async function uploadMaterial(req, res, next) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    // Strict boundary: verified UNILAG students only can upload
    if (user.verificationStatus !== 'verified' && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Student verification required. Please verify your student status to upload materials.'
      });
    }

    const {
      title,
      description,
      courseCode,
      department,
      level,
      semester,
      materialType,
      academicSession,
      fileUrl,
      fileName,
      fileSizeBytes,
      mimeType,
      isVerifiedOfficial,
      sourceType,
      sourceAttribution
    } = req.body;

    // Validate title
    if (!title || typeof title !== 'string' || title.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Material title is required and must be at least 3 characters long.'
      });
    }
    if (title.trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: 'Material title cannot exceed 150 characters.'
      });
    }

    // Handle uploaded file via storage abstraction (or allow fileUrl/fileName for API compatibility)
    let resolvedFileUrl = fileUrl && typeof fileUrl === 'string' ? fileUrl.trim() : '';
    let resolvedFileName = fileName && typeof fileName === 'string' ? fileName.trim() : '';
    let resolvedFileSizeBytes = typeof fileSizeBytes === 'number' && fileSizeBytes >= 0 ? fileSizeBytes : Number(fileSizeBytes) || 0;
    let resolvedMimeType = mimeType && typeof mimeType === 'string' ? mimeType.trim() : 'application/pdf';

    if (req.file) {
      const stored = await uploadFile(req.file, { folder: 'materials' });
      resolvedFileUrl = stored.fileUrl;
      resolvedFileName = stored.fileName;
      resolvedFileSizeBytes = stored.fileSizeBytes;
      resolvedMimeType = stored.mimeType;
    }

    // Validate file details
    if (!resolvedFileUrl) {
      return res.status(400).json({
        success: false,
        message: 'A material file or file URL is required.'
      });
    }
    if (!isSafeMaterialUrl(resolvedFileUrl)) {
      return res.status(400).json({
        success: false,
        message: 'File URL must start with https://, http://, or be an uploaded file.'
      });
    }
    if (!resolvedFileName) {
      return res.status(400).json({
        success: false,
        message: 'File name is required.'
      });
    }

    // Validate course code
    if (!courseCode || typeof courseCode !== 'string' || !isValidCourseCode(courseCode)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course code format. Expected format like "PCH 301" or "PCT 402".'
      });
    }

    // Validate department
    if (!department || typeof department !== 'string' || !isValidDepartmentCode(department)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department code. Must be CPH, PCH, PCT, PCG, or PCL.'
      });
    }

    // Validate academic level
    if (!level || typeof level !== 'string' || !isValidLevel(level)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid academic level. Must be 200L, 300L, 400L, or 500L.'
      });
    }

    // Validate semester
    if (!semester || typeof semester !== 'string' || !isValidSemester(semester)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid semester. Must be "First Semester" or "Second Semester".'
      });
    }

    // Validate material type
    if (!materialType || typeof materialType !== 'string' || !isValidMaterialType(materialType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid material type. Must be one of: ${MATERIAL_TYPES.join(', ')}`
      });
    }

    // Validate optional academic session
    if (academicSession && !isValidAcademicSession(academicSession)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid academic session format. Expected format like "2024/2025".'
      });
    }

    const canMarkOfficial = ['admin', 'moderator', 'pans_exec'].includes(user.role);
    const normalizedSourceType =
      typeof sourceType === 'string' && ALLOWED_SOURCE_TYPES.has(sourceType.trim().toLowerCase())
        ? sourceType.trim().toLowerCase()
        : (isVerifiedOfficial ? 'official' : 'unofficial');
    const cleanAttribution = typeof sourceAttribution === 'string'
      ? sourceAttribution.trim().slice(0, 120)
      : '';
    const verifiedOfficial = Boolean(
      canMarkOfficial && (isVerifiedOfficial === true || isVerifiedOfficial === 'true' || normalizedSourceType === 'official')
    );

    const newMaterial = new Material({
      title: title.trim(),
      description: description && typeof description === 'string' ? description.trim() : '',
      uploader: user._id,
      courseCode: courseCode.trim().toUpperCase(),
      department: department.trim().toUpperCase(),
      level: level.trim(),
      semester: semester.trim(),
      materialType: materialType.trim(),
      academicSession: academicSession ? academicSession.trim() : null,
      fileUrl: resolvedFileUrl,
      fileName: resolvedFileName,
      fileSizeBytes: resolvedFileSizeBytes,
      mimeType: resolvedMimeType,
      sourceType: normalizedSourceType,
      sourceAttribution: cleanAttribution,
      isVerifiedOfficial: verifiedOfficial
    });

    await newMaterial.save();

    // Increment uploader stats and award +10 reputation points
    await User.findByIdAndUpdate(user._id, {
      $inc: {
        'stats.materialsCount': 1,
        'stats.reputationPoints': 10
      }
    });

    await awardPoints(user._id, 'material_uploaded', { targetId: newMaterial._id });

    await newMaterial.populate('uploader', 'fullName level department verificationStatus role avatar matricNumber');

    return res.status(201).json({
      success: true,
      message: 'Material uploaded successfully.',
      material: newMaterial.toSafeMaterial(user._id)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve materials with filtering, search, sorting, and pagination
 * GET /api/materials
 */
async function getMaterials(req, res, next) {
  try {
    const {
      level,
      department,
      semester,
      courseCode,
      materialType,
      academicSession,
      sourceType,
      bookmarked,
      search,
      sort,
      page = 1,
      limit = 20
    } = req.query;

    const query = { isDeleted: false };
    const andConditions = [];
    const savedIds = Array.isArray(req.user?.bookmarkedMaterials)
      ? req.user.bookmarkedMaterials.map(String)
      : [];

    if (bookmarked === 'true') {
      if (savedIds.length === 0) {
        return res.status(200).json({
          success: true,
          materials: [],
          counts: { all: 0, official: 0, unofficial: 0, saved: 0 },
          pagination: { page: 1, limit: Math.max(1, Math.min(50, parseInt(limit, 10) || 20)), total: 0, totalPages: 1 }
        });
      }
      query._id = { $in: savedIds };
    }

    // Filter by academic level
    if (typeof level === 'string' && level && level !== 'all') {
      query.level = level.trim();
    }

    // Filter by department
    if (typeof department === 'string' && department && department !== 'all') {
      const deptUpper = department.trim().toUpperCase();
      if (isValidDepartmentCode(deptUpper)) {
        query.department = deptUpper;
      }
    }

    // Filter by semester
    if (typeof semester === 'string' && semester && semester !== 'all') {
      query.semester = semester.trim();
    }

    // Filter by course code
    if (typeof courseCode === 'string' && courseCode && courseCode !== 'all') {
      query.courseCode = courseCode.trim().toUpperCase();
    }

    // Filter by material type
    if (typeof materialType === 'string' && materialType && materialType !== 'all') {
      query.materialType = materialType.trim();
    }

    // Filter by academic session
    if (typeof academicSession === 'string' && academicSession && academicSession !== 'all') {
      query.academicSession = academicSession.trim();
    }

    // Search query across title, description, courseCode, or sourceAttribution (escaped)
    if (typeof search === 'string' && search.trim()) {
      const escaped = search.trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      andConditions.push({
        $or: [{ title: regex }, { description: regex }, { courseCode: regex }, { sourceAttribution: regex }]
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Compute live official vs unofficial counts under the current non-source filters
    const baseQuery = { ...query };
    const requestedSource =
      typeof sourceType === 'string' && ALLOWED_SOURCE_TYPES.has(sourceType.trim().toLowerCase())
        ? sourceType.trim().toLowerCase()
        : null;

    if (requestedSource === 'official') {
      const officialOr = [{ sourceType: 'official' }, { isVerifiedOfficial: true }];
      query.$and = [...(query.$and || []), { $or: officialOr }];
    } else if (requestedSource === 'unofficial') {
      query.$and = [
        ...(query.$and || []),
        { sourceType: { $ne: 'official' } },
        { isVerifiedOfficial: { $ne: true } }
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    // Sorting config
    let sortConfig = { createdAt: -1 };
    if (sort === 'downloads') {
      sortConfig = { downloadsCount: -1, createdAt: -1 };
    } else if (sort === 'popular') {
      sortConfig = { downloadsCount: -1, viewsCount: -1, likesCount: -1, createdAt: -1 };
    }

    const [materials, total, matchingBase] = await Promise.all([
      Material.find(query)
        .sort(sortConfig)
        .skip(skip)
        .limit(limitNum)
        .populate('uploader', 'fullName level department verificationStatus role avatar matricNumber'),
      Material.countDocuments(query),
      Material.find(baseQuery).select('sourceType isVerifiedOfficial')
    ]);

    let officialCount = 0;
    let unofficialCount = 0;
    for (const m of matchingBase) {
      if (getEffectiveSourceType(m) === 'official') officialCount += 1;
      else unofficialCount += 1;
    }

    const currentUserId = req.user ? req.user._id : null;
    const currentUserIdStr = currentUserId ? String(currentUserId) : '';
    const savedSet = new Set(savedIds);
    const safeMaterials = materials.map((m) => {
      const safe = m.toSafeMaterial(currentUserId);
      safe.sourceType = getEffectiveSourceType(safe);
      safe.sourceAttribution = safe.sourceAttribution || '';
      safe.isVerifiedOfficial = Boolean(safe.isVerifiedOfficial);
      safe.hasBookmarked = savedSet.has(String(safe._id));
      const helpfulList = Array.isArray(m.helpfulBy) ? m.helpfulBy.map(String) : [];
      safe.helpfulCount = helpfulList.length;
      safe.hasMarkedHelpful = Boolean(currentUserIdStr && helpfulList.includes(currentUserIdStr));
      return safe;
    });

    return res.status(200).json({
      success: true,
      materials: safeMaterials,
      counts: {
        all: officialCount + unofficialCount,
        official: officialCount,
        unofficial: unofficialCount,
        saved: savedIds.length
      },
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
 * Retrieve single material details by ID and increment views
 * GET /api/materials/:id
 */
async function getMaterialById(req, res, next) {
  try {
    const { id } = req.params;

    const material = await Material.findOne({ _id: id, isDeleted: false }).populate(
      'uploader',
      'fullName level department verificationStatus role avatar matricNumber'
    );

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found.'
      });
    }

    const currentUserId = req.user ? req.user._id : null;
    const PostView = require('../models/PostView');
    const viewKey = `mat_${String(id)}`;
    if (currentUserId) {
      const viewId = `${viewKey}__${String(currentUserId)}`;
      const existing = (await PostView.findById(viewId)) || (await PostView.findOne({ post: viewKey, viewer: String(currentUserId) }));
      if (!existing) {
        await PostView.create({ _id: viewId, post: viewKey, viewer: String(currentUserId) }).catch(() => {});
      }
    }
    const matViewRows = await PostView.find({ post: viewKey }).select('viewer');
    const exactViews = new Set(matViewRows.map((v) => String(v.viewer))).size;
    if (exactViews !== (Number(material.viewsCount) || 0)) {
      await Material.findByIdAndUpdate(id, { $set: { viewsCount: exactViews } }).catch(() => {});
    }
    material.viewsCount = exactViews;

    const safe = material.toSafeMaterial(currentUserId);
    safe.sourceType = getEffectiveSourceType(safe);
    safe.sourceAttribution = safe.sourceAttribution || '';
    safe.isVerifiedOfficial = Boolean(safe.isVerifiedOfficial);

    return res.status(200).json({
      success: true,
      material: safe
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Download material: record atomic download counter and award uploader reputation
 * GET/POST /api/materials/:id/download
 */
async function downloadMaterial(req, res, next) {
  try {
    const { id } = req.params;

    const material = await Material.findOne({ _id: id, isDeleted: false });

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found.'
      });
    }

    if (!isSafeMaterialUrl(material.fileUrl)) {
      return res.status(400).json({
        success: false,
        message: 'This material has an invalid or unsupported download link.'
      });
    }

    // Atomically increment downloadsCount
    const updatedMaterial = await Material.findByIdAndUpdate(
      id,
      { $inc: { downloadsCount: 1 } },
      { new: true }
    );

    // Award uploader +2 reputation points
    if (material.uploader) {
      await User.findByIdAndUpdate(material.uploader, {
        $inc: { 'stats.reputationPoints': 2 }
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Download initiated.',
      downloadUrl: material.fileUrl,
      fileName: material.fileName,
      downloadsCount: updatedMaterial ? updatedMaterial.downloadsCount : material.downloadsCount + 1
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update material details
 * PATCH /api/materials/:id
 */
async function updateMaterial(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const material = await Material.findOne({ _id: id, isDeleted: false });

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found.'
      });
    }

    const isUploader = Boolean(material.uploader && material.uploader.toString() === user._id.toString());
    const isStaff = ['admin', 'moderator', 'pans_exec'].includes(user.role);
    const isAdmin = user.role === 'admin';

    if (!isUploader && !isAdmin && !isStaff) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to edit this material.'
      });
    }

    const {
      title,
      description,
      courseCode,
      materialType,
      department,
      level,
      semester,
      academicSession,
      fileUrl,
      fileName,
      sourceType,
      sourceAttribution,
      isVerifiedOfficial
    } = req.body;

    // Non-owner moderators/PANS execs may only verify/unverify official status
    const canEditContent = isUploader || isAdmin;
    if (!canEditContent && isStaff) {
      if (isVerifiedOfficial !== undefined) {
        material.isVerifiedOfficial = Boolean(isVerifiedOfficial);
        if (material.isVerifiedOfficial) material.sourceType = 'official';
      }
      if (sourceType !== undefined && typeof sourceType === 'string' && ALLOWED_SOURCE_TYPES.has(sourceType.trim().toLowerCase())) {
        material.sourceType = sourceType.trim().toLowerCase();
        if (material.sourceType === 'unofficial') material.isVerifiedOfficial = false;
      }
      if (sourceAttribution !== undefined) {
        material.sourceAttribution = typeof sourceAttribution === 'string' ? sourceAttribution.trim().slice(0, 120) : '';
      }
      await material.save();
      await material.populate('uploader', 'fullName level department verificationStatus role avatar matricNumber');
      const safe = material.toSafeMaterial(user._id);
      safe.sourceType = getEffectiveSourceType(safe);
      safe.isVerifiedOfficial = Boolean(safe.isVerifiedOfficial);
      return res.status(200).json({
        success: true,
        message: 'Material source status updated.',
        material: safe
      });
    }

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Material title must be at least 3 characters.'
        });
      }
      if (title.trim().length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Material title cannot exceed 150 characters.'
        });
      }
      material.title = title.trim();
    }

    if (description !== undefined) {
      material.description = typeof description === 'string' ? description.trim() : '';
    }

    if (courseCode !== undefined) {
      if (!isValidCourseCode(courseCode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course code format.'
        });
      }
      material.courseCode = courseCode.trim().toUpperCase();
    }

    if (materialType !== undefined) {
      if (!isValidMaterialType(materialType)) {
        return res.status(400).json({
          success: false,
          message: `Invalid material type. Must be one of: ${MATERIAL_TYPES.join(', ')}`
        });
      }
      material.materialType = materialType.trim();
    }

    if (department !== undefined) {
      if (!isValidDepartmentCode(department)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid department code.'
        });
      }
      material.department = department.trim().toUpperCase();
    }

    if (level !== undefined) {
      if (!isValidLevel(level)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid level.'
        });
      }
      material.level = level.trim();
    }

    if (semester !== undefined) {
      if (!isValidSemester(semester)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid semester.'
        });
      }
      material.semester = semester.trim();
    }

    if (academicSession !== undefined) {
      if (academicSession && !isValidAcademicSession(academicSession)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid academic session format.'
        });
      }
      material.academicSession = academicSession ? academicSession.trim() : null;
    }

    if (fileUrl !== undefined) {
      const trimmedUrl = typeof fileUrl === 'string' ? fileUrl.trim() : '';
      if (!trimmedUrl || !isSafeMaterialUrl(trimmedUrl)) {
        return res.status(400).json({
          success: false,
          message: 'File URL must start with https://, http://, or be an uploaded file.'
        });
      }
      material.fileUrl = trimmedUrl;
    }

    if (fileName !== undefined && typeof fileName === 'string' && fileName.trim()) {
      material.fileName = fileName.trim().slice(0, 150);
    }

    if (sourceType !== undefined) {
      if (typeof sourceType !== 'string' || !ALLOWED_SOURCE_TYPES.has(sourceType.trim().toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: 'Source type must be either "official" or "unofficial".'
        });
      }
      const nextSource = sourceType.trim().toLowerCase();
      material.sourceType = nextSource;
      if (nextSource === 'unofficial') {
        material.isVerifiedOfficial = false;
      } else if (isStaff && isVerifiedOfficial === undefined) {
        material.isVerifiedOfficial = true;
      } else if (!isStaff) {
        material.isVerifiedOfficial = false;
      }
    }

    if (sourceAttribution !== undefined) {
      material.sourceAttribution = typeof sourceAttribution === 'string'
        ? sourceAttribution.trim().slice(0, 120)
        : '';
    }

    if (isVerifiedOfficial !== undefined && isStaff) {
      material.isVerifiedOfficial = Boolean(isVerifiedOfficial);
      if (material.isVerifiedOfficial) {
        material.sourceType = 'official';
      }
    }

    if (req.file) {
      const previousUrl = material.fileUrl;
      const stored = await uploadFile(req.file, { folder: 'materials' });
      material.fileUrl = stored.fileUrl;
      material.fileName = stored.fileName;
      material.fileSizeBytes = stored.fileSizeBytes;
      material.mimeType = stored.mimeType;
      if (previousUrl && previousUrl !== stored.fileUrl) {
        deleteFile(previousUrl).catch(() => {});
      }
    }

    await material.save();
    await material.populate('uploader', 'fullName level department verificationStatus role avatar matricNumber');

    const safe = material.toSafeMaterial(user._id);
    safe.sourceType = getEffectiveSourceType(safe);
    safe.sourceAttribution = safe.sourceAttribution || '';
    safe.isVerifiedOfficial = Boolean(safe.isVerifiedOfficial);
    const helpfulList = Array.isArray(material.helpfulBy) ? material.helpfulBy.map(String) : [];
    safe.helpfulCount = helpfulList.length;
    safe.hasMarkedHelpful = helpfulList.includes(String(user._id));
    safe.hasBookmarked = Array.isArray(user.bookmarkedMaterials) && user.bookmarkedMaterials.map(String).includes(String(material._id));

    return res.status(200).json({
      success: true,
      message: 'Material updated successfully.',
      material: safe
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a material (soft delete)
 * DELETE /api/materials/:id
 */
async function deleteMaterial(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const material = await Material.findOne({ _id: id, isDeleted: false });

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found.'
      });
    }

    const isUploader = Boolean(material.uploader && material.uploader.toString() === user._id.toString());
    const isStaff = ['admin', 'moderator'].includes(user.role);

    if (!isUploader && !isStaff) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this material.'
      });
    }

    material.isDeleted = true;
    await material.save();

    // Remove orphaned file from Cloudinary / local storage (non-blocking)
    if (material.fileUrl) {
      deleteFile(material.fileUrl).catch(() => {});
    }

    // Decrement uploader material count (prevent negative)
    if (material.uploader) {
      const uploaderDoc = await User.findById(material.uploader);
      if (uploaderDoc) {
        const currentCount = Number(uploaderDoc.stats?.materialsCount) || 0;
        await User.findByIdAndUpdate(material.uploader, {
          $set: { 'stats.materialsCount': Math.max(0, currentCount - 1) }
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Material deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Toggle bookmark/save on a Vault material for exam revision
 * POST /api/materials/:id/bookmark
 */
async function toggleBookmarkMaterial(req, res, next) {
  try {
    const { id } = req.params;
    const material = await Material.findOne({ _id: id, isDeleted: false });
    if (!material) {
      return res.status(404).json({ success: false, message: 'Material not found.' });
    }

    const user = await User.findById(req.user._id);
    const saved = Array.isArray(user.bookmarkedMaterials) ? user.bookmarkedMaterials.map(String) : [];
    const targetId = String(material._id);
    const idx = saved.indexOf(targetId);
    let bookmarked = false;
    if (idx >= 0) {
      saved.splice(idx, 1);
      bookmarked = false;
    } else {
      saved.push(targetId);
      bookmarked = true;
    }
    user.bookmarkedMaterials = saved;
    await user.save({ validateBeforeSave: false });

    return res.status(200).json({
      success: true,
      bookmarked,
      savedCount: saved.length,
      message: bookmarked ? 'Saved to your Vault bookmarks.' : 'Removed from saved materials.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Toggle "Helpful" upvote on a Vault material
 * POST /api/materials/:id/helpful
 */
async function toggleHelpfulMaterial(req, res, next) {
  try {
    const { id } = req.params;
    const material = await Material.findOne({ _id: id, isDeleted: false });
    if (!material) {
      return res.status(404).json({ success: false, message: 'Material not found.' });
    }

    const meId = String(req.user._id);
    const list = Array.isArray(material.helpfulBy) ? material.helpfulBy.map(String) : [];
    const idx = list.indexOf(meId);
    let helpful = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      helpful = false;
    } else {
      list.push(meId);
      helpful = true;
    }
    material.helpfulBy = list;
    await material.save();

    return res.status(200).json({
      success: true,
      helpful,
      helpfulCount: list.length
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  uploadMaterial,
  getMaterials,
  getMaterialById,
  downloadMaterial,
  updateMaterial,
  deleteMaterial,
  toggleBookmarkMaterial,
  toggleHelpfulMaterial
};
