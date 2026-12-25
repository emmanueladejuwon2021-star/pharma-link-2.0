const express = require('express');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');
const { verifyToken } = require('../utils/token');
const User = require('../models/User');
const c = require('../controllers/supportController');

const router = express.Router();
const admin = requireRole('admin', 'moderator');

async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = verifyToken(token);
      if (decoded?.id) {
        const user = await User.findById(decoded.id);
        if (user && !user.isSuspended) req.user = user;
      }
    }
  } catch (_) {
    // Proceed as anonymous visitor for public FAQs
  }
  next();
}

// Public / optional-auth FAQ browsing so visitors & waitlist students can read help answers
router.get('/faqs', optionalAuth, c.listFaqs);

// Everything below requires authentication (allowed for pending/waiting-list students too)
router.use(requireAuth);

router.post('/faqs', admin, c.createFaq);
router.patch('/faqs/:id', admin, c.updateFaq);
router.delete('/faqs/:id', admin, c.deleteFaq);

router.post('/tickets', c.createTicket);
router.get('/tickets', c.listTickets);
router.patch('/tickets/:id', admin, c.updateTicket);

router.post('/feedback', c.createFeedback);
router.get('/feedback', admin, c.listFeedback);
router.patch('/feedback/:id', admin, c.updateFeedback);

module.exports = router;
