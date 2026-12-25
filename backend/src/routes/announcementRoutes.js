const express = require('express');
const {
  createAnnouncement,
  getAnnouncements,
  getAnnouncementById,
  updateAnnouncement,
  togglePinAnnouncement,
  deleteAnnouncement
} = require('../controllers/announcementController');
const { requireAuth, requireRole, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth, requireVerified);

router.get('/', requireAuth, getAnnouncements);
router.post('/', requireAuth, requireRole('pans_exec', 'level_rep', 'admin'), createAnnouncement);
router.get('/:id', requireAuth, getAnnouncementById);
router.patch('/:id', requireAuth, requireRole('pans_exec', 'level_rep', 'admin'), updateAnnouncement);
router.post('/:id/pin', requireAuth, requireRole('pans_exec', 'admin'), togglePinAnnouncement);
router.delete('/:id', requireAuth, deleteAnnouncement);

module.exports = router;
