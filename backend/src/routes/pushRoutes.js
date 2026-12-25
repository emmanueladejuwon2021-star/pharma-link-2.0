const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  sendTestPush
} = require('../controllers/pushController');

const router = express.Router();

router.get('/vapid-public-key', getVapidPublicKey);
router.post('/subscribe', requireAuth, subscribe);
router.post('/unsubscribe', requireAuth, unsubscribe);
router.post('/test', requireAuth, sendTestPush);

module.exports = router;
