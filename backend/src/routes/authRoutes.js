const express = require('express');
const { register, login, getMe, changePassword, requestPasswordReset, deleteMyAccount } = require('../controllers/authController');
const { validatePasswordResetToken, consumePasswordResetToken } = require('../controllers/passwordResetController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', requestPasswordReset);
router.get('/reset-password/:token', validatePasswordResetToken);
router.post('/reset-password/:token', consumePasswordResetToken);
router.get('/me', requireAuth, getMe);
router.post('/change-password', requireAuth, changePassword);
router.delete('/me', requireAuth, deleteMyAccount);

module.exports = router;
