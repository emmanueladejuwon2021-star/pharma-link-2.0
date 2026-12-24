const express = require('express');
const { requireAuth, requireRole, requireVerified } = require('../middleware/authMiddleware');
const c = require('../controllers/questController');

const router = express.Router();
const author = requireRole('admin', 'moderator', 'pans_exec');

router.use(requireAuth);

// Admin authoring (declared before parameterised student routes)
router.get('/admin/all', author, c.adminList);
router.post('/admin', author, c.adminCreate);
router.put('/admin/:id', author, c.adminUpdate);
router.delete('/admin/:id', author, c.adminDelete);

router.get('/', requireVerified, c.listActive);
router.get('/completed', requireVerified, c.myCompleted);
router.post('/:id/attempt', requireVerified, c.attemptQuest);

module.exports = router;
