const express = require('express');
const { requireAuth, requireRole, requireVerified } = require('../middleware/authMiddleware');
const c = require('../controllers/quizController');

const router = express.Router();
const author = requireRole('admin', 'moderator', 'pans_exec');

router.use(requireAuth);

// Admin authoring (declared before parameterised student routes)
router.get('/admin/all', author, c.adminList);
router.post('/admin', author, c.adminCreate);
router.put('/admin/:id', author, c.adminUpdate);
router.delete('/admin/:id', author, c.adminDelete);

router.get('/today', requireVerified, c.getToday);
router.get('/streak', requireVerified, c.getStreak);
router.get('/history', requireVerified, c.getHistory);
router.post('/:id/attempt', requireVerified, c.attemptQuiz);

module.exports = router;
