const express = require('express');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');
const c = require('../controllers/analyticsController');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));
router.get('/summary', c.getSummary);
router.get('/timeseries', c.getTimeSeries);
router.get('/export', c.exportCsv);

module.exports = router;
