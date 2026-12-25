const express = require('express');
const { getUserBookmarks } = require('../controllers/engagementController');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireAuth, requireVerified, getUserBookmarks);

module.exports = router;
