const express = require('express');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');
const c = require('../controllers/supportController');

const router = express.Router();
const admin = requireRole('admin');

router.use(requireAuth);

router.get('/faqs', c.listFaqs);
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
