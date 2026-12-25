const express = require('express');
const { getMyGamification, getLeaderboard } = require('../controllers/gamificationController');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth, requireVerified);

router.get('/me', requireAuth, getMyGamification);
router.get('/leaderboard', requireAuth, getLeaderboard);

module.exports = router;
