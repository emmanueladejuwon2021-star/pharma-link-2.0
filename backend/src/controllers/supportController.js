const FaqItem = require('../models/FaqItem');
const SupportTicket = require('../models/SupportTicket');
const Feedback = require('../models/Feedback');

const { TICKET_STATUSES, TICKET_CATEGORIES, TICKET_TRANSITIONS } = SupportTicket;
const { FEEDBACK_TYPES, FEEDBACK_STATUSES } = Feedback;

const bad = (res, message, code = 400) => res.status(code).json({ success: false, message });
const validId = (id) => typeof id === 'string' && id.trim().length > 0;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// ---- FAQ ----
exports.listFaqs = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const filter = isAdmin && req.query.all === 'true' ? {} : { isPublished: true };
    if (str(req.query.category)) filter.category = str(req.query.category);
    if (str(req.query.q)) {
      const q = str(req.query.q).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ question: new RegExp(q, 'i') }, { answer: new RegExp(q, 'i') }];
    }
    const faqs = await FaqItem.find(filter).sort({ category: 1, order: 1, createdAt: 1 });
    res.json({ success: true, faqs });
  } catch (e) { next(e); }
};

exports.createFaq = async (req, res, next) => {
  try {
    const question = str(req.body.question);
    const answer = str(req.body.answer);
    if (!question || !answer) return bad(res, 'Question and answer are required.');
    const faq = await FaqItem.create({
      question,
      answer,
      category: str(req.body.category) || 'General',
      order: Number.isFinite(Number(req.body.order)) ? Number(req.body.order) : 0,
      isPublished: req.body.isPublished !== false,
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, faq });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};

exports.updateFaq = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Invalid FAQ id.');
    const faq = await FaqItem.findById(req.params.id);
    if (!faq) return bad(res, 'FAQ not found.', 404);
    ['question', 'answer', 'category'].forEach((k) => {
      if (req.body[k] !== undefined) {
        if (!str(req.body[k])) return;
        faq[k] = str(req.body[k]);
      }
    });
    if (req.body.order !== undefined && Number.isFinite(Number(req.body.order))) faq.order = Number(req.body.order);
    if (typeof req.body.isPublished === 'boolean') faq.isPublished = req.body.isPublished;
    await faq.save();
    res.json({ success: true, faq });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};

exports.deleteFaq = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Invalid FAQ id.');
    const faq = await FaqItem.findByIdAndDelete(req.params.id);
    if (!faq) return bad(res, 'FAQ not found.', 404);
    res.json({ success: true });
  } catch (e) { next(e); }
};

// ---- Tickets ----
exports.createTicket = async (req, res, next) => {
  try {
    const subject = str(req.body.subject);
    const message = str(req.body.message);
    const category = str(req.body.category) || 'other';
    if (!subject || !message) return bad(res, 'Subject and message are required.');
    if (!TICKET_CATEGORIES.includes(category)) return bad(res, 'Invalid ticket category.');
    const ticket = await SupportTicket.create({ user: req.user._id, subject, message, category });
    res.status(201).json({ success: true, ticket });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};

exports.listTickets = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const filter = isAdmin && req.query.mine !== 'true' ? {} : { user: req.user._id };
    if (req.query.status) {
      if (!TICKET_STATUSES.includes(req.query.status)) return bad(res, 'Invalid status filter.');
      filter.status = req.query.status;
    }
    const q = SupportTicket.find(filter).sort({ createdAt: -1 }).limit(200);
    if (isAdmin) q.populate('user', 'fullName email matricNumber');
    res.json({ success: true, tickets: await q });
  } catch (e) { next(e); }
};

exports.updateTicket = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Invalid ticket id.');
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return bad(res, 'Ticket not found.', 404);
    const { status } = req.body;
    if (status !== undefined && status !== ticket.status) {
      if (!TICKET_STATUSES.includes(status)) return bad(res, 'Invalid ticket status.');
      if (!TICKET_TRANSITIONS[ticket.status].includes(status)) {
        return bad(res, `Cannot move ticket from ${ticket.status} to ${status}.`);
      }
      ticket.status = status;
      ticket.resolvedAt = status === 'resolved' || status === 'closed' ? new Date() : undefined;
    }
    if (req.body.adminResponse !== undefined) ticket.adminResponse = str(req.body.adminResponse);
    ticket.handledBy = req.user._id;
    await ticket.save();
    res.json({ success: true, ticket });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};

// ---- Feedback ----
exports.createFeedback = async (req, res, next) => {
  try {
    const message = str(req.body.message);
    const type = str(req.body.type) || 'suggestion';
    if (!message) return bad(res, 'Feedback message is required.');
    if (!FEEDBACK_TYPES.includes(type)) return bad(res, 'Invalid feedback type.');
    const doc = { user: req.user._id, type, message };
    if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== '') {
      const r = Number(req.body.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) return bad(res, 'Rating must be a whole number from 1 to 5.');
      doc.rating = r;
    }
    const feedback = await Feedback.create(doc);
    res.status(201).json({ success: true, feedback });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};

exports.listFeedback = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) {
      if (!FEEDBACK_STATUSES.includes(req.query.status)) return bad(res, 'Invalid status filter.');
      filter.status = req.query.status;
    }
    if (req.query.type) {
      if (!FEEDBACK_TYPES.includes(req.query.type)) return bad(res, 'Invalid type filter.');
      filter.type = req.query.type;
    }
    const feedback = await Feedback.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('user', 'fullName email matricNumber');
    res.json({ success: true, feedback });
  } catch (e) { next(e); }
};

exports.updateFeedback = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Invalid feedback id.');
    const fb = await Feedback.findById(req.params.id);
    if (!fb) return bad(res, 'Feedback not found.', 404);
    if (req.body.status !== undefined) {
      if (!FEEDBACK_STATUSES.includes(req.body.status)) return bad(res, 'Invalid feedback status.');
      fb.status = req.body.status;
    }
    if (req.body.adminNote !== undefined) fb.adminNote = str(req.body.adminNote);
    await fb.save();
    res.json({ success: true, feedback: fb });
  } catch (e) {
    if (e.name === 'ValidationError') return bad(res, e.message);
    next(e);
  }
};
