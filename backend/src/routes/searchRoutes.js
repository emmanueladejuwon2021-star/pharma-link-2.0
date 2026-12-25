const express = require('express');
const { globalSearch } = require('../controllers/searchController');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();

// Search is restricted to verified pharmacy students
router.get('/', requireAuth, requireVerified, globalSearch);

module.exports = router;
