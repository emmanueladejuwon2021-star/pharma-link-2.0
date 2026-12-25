const express = require('express');
const {
  uploadMaterial,
  getMaterials,
  getMaterialById,
  downloadMaterial,
  updateMaterial,
  deleteMaterial,
  toggleBookmarkMaterial,
  toggleHelpfulMaterial
} = require('../controllers/materialController');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');
const { uploadMaterialFile } = require('../middleware/uploadMiddleware');

const router = express.Router();
router.use(requireAuth, requireVerified);

// List materials and upload material
router.get('/', requireAuth, getMaterials);
router.post('/', requireAuth, uploadMaterialFile, uploadMaterial);

// Single material retrieval, update (supports file replacement), and delete
router.get('/:id', requireAuth, getMaterialById);
router.patch('/:id', requireAuth, uploadMaterialFile, updateMaterial);
router.put('/:id', requireAuth, uploadMaterialFile, updateMaterial);
router.delete('/:id', requireAuth, deleteMaterial);

// Download tracking, bookmarks, and helpful upvote
router.get('/:id/download', requireAuth, downloadMaterial);
router.post('/:id/download', requireAuth, downloadMaterial);
router.post('/:id/bookmark', requireAuth, toggleBookmarkMaterial);
router.post('/:id/helpful', requireAuth, toggleHelpfulMaterial);

module.exports = router;
