const FaqItem = require('../models/FaqItem');
const SupportTicket = require('../models/SupportTicket');
const Feedback = require('../models/Feedback');
const { sendNotification } = require('./notificationController');

const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const TICKET_CATEGORIES = ['account', 'technical', 'content', 'verification', 'other'];
const FEEDBACK_TYPES = ['suggestion', 'bug', 'compliment', 'other'];
const FEEDBACK_STATUSES = ['new', 'reviewed', 'planned', 'resolved', 'dismissed', 'archived'];

const DEFAULT_FAQS = [
  {
    question: 'Why am I on the verification waiting list?',
    answer:
      'BD-Pharm is restricted strictly to verified 200L–500L UNILAG Faculty of Pharmacy students. After you register, an administrator reviews your UNILAG email, matric number, proof document, and selfie before unlocking the feed, vault, and other features.',
    category: 'Verification',
    order: 1,
    isPublished: true
  },
  {
    question: 'Which documents are accepted for student verification?',
    answer:
      'You can upload a clear JPG, PNG, WebP image or PDF (under 3 MB) of your Faculty ID Card, UNILAG Student ID Card, duly signed Course Registration Form, or Exam Docket / Slip — plus a clear photo of yourself so admins can confirm your identity.',
    category: 'Verification',
    order: 2,
    isPublished: true
  },
  {
    question: 'What should I do if my verification was rejected?',
    answer:
      'Sign in to see the exact reason left by the admin on your Waiting List screen. Then upload a clearer or corrected proof document and selfie and tap "Resubmit for Admin Review".',
    category: 'Verification',
    order: 3,
    isPublished: true
  },
  {
    question: 'How long does approval take, and do I need to keep refreshing?',
    answer:
      'Most applications are reviewed promptly by PANS admins. The Waiting List screen automatically checks your status every 30 seconds while open, and you can also tap "Check Status" anytime.',
    category: 'Account',
    order: 4,
    isPublished: true
  },
  {
    question: 'Where can I find lecture notes and past questions?',
    answer:
      'Once your account is verified, open the Vault tab in the navigation bar to browse, search, filter, and download notes, past questions, and lab manuals organized by level and course.',
    category: 'Materials',
    order: 5,
    isPublished: true
  },
  {
    question: 'How do I report an issue or contact PANS admins?',
    answer:
      'Switch to the "Tickets" tab right here in Help & Support to open a support ticket with your category and message. An admin will reply directly on your ticket and update its status.',
    category: 'General',
    order: 6,
    isPublished: true
  }
];

const bad = (res, message, code = 400) => res.status(code).json({ success: false, message });
const validId = (id) => typeof id === 'string' && id.trim().length > 0;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

let seedPromise = null;
async function ensureDefaultFaqs() {
  try {
    const count = await FaqItem.countDocuments({});
    if (count > 0) return;
    if (!seedPromise) {
      seedPromise = (async () => {
        for (const item of DEFAULT_FAQS) {
          await FaqItem.create(item);
        }
      })().finally(() => {
        seedPromise = null;
      });
    }
    await seedPromise;
  } catch (_) {
    // Non-fatal: still return empty list if seeding fails
  }
}

// ========================================================
// FAQs
// ========================================================
exports.listFaqs = async (req, res, next) => {
  try {
    await ensureDefaultFaqs();

    const q = str(req.query.q).toLowerCase();
    const category = str(req.query.category);
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'moderator');
    const showAll = isAdmin && req.query.all === 'true';

    const query = {};
    if (!showAll) query.isPublished = true;
    if (category && category.toLowerCase() !== 'all') query.category = category;

    let faqs = await FaqItem.find(query).sort({ order: 1, createdAt: -1 });

    if (q) {
      faqs = faqs.filter((item) => {
        const question = String(item.question || '').toLowerCase();
        const answer = String(item.answer || '').toLowerCase();
        const cat = String(item.category || '').toLowerCase();
        return question.includes(q) || answer.includes(q) || cat.includes(q);
      });
    }

    const allPublished = showAll ? faqs : await FaqItem.find({ isPublished: true });
    const categories = Array.from(
      new Set(allPublished.map((f) => f.category).filter(Boolean))
    ).sort();

    return res.status(200).json({
      success: true,
      count: faqs.length,
      categories,
      faqs
    });
  } catch (e) {
    next(e);
  }
};

exports.createFaq = async (req, res, next) => {
  try {
    const question = str(req.body.question);
    const answer = str(req.body.answer);
    const category = str(req.body.category) || 'General';
    const order = Number.isFinite(Number(req.body.order)) ? Number(req.body.order) : 99;
    const isPublished = req.body.isPublished !== false;

    if (!question || !answer) {
      return bad(res, 'Both question and answer are required.');
    }
    if (question.length > 240) return bad(res, 'Question must be 240 characters or fewer.');
    if (answer.length > 2000) return bad(res, 'Answer must be 2000 characters or fewer.');

    const faq = await FaqItem.create({
      question,
      answer,
      category: category.slice(0, 40),
      order,
      isPublished,
      createdBy: req.user._id
    });

    return res.status(201).json({ success: true, faq });
  } catch (e) {
    next(e);
  }
};

exports.updateFaq = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid FAQ ID.');

    const updates = {};
    if (req.body.question !== undefined) {
      const q = str(req.body.question);
      if (!q) return bad(res, 'Question cannot be empty.');
      if (q.length > 240) return bad(res, 'Question must be 240 characters or fewer.');
      updates.question = q;
    }
    if (req.body.answer !== undefined) {
      const a = str(req.body.answer);
      if (!a) return bad(res, 'Answer cannot be empty.');
      if (a.length > 2000) return bad(res, 'Answer must be 2000 characters or fewer.');
      updates.answer = a;
    }
    if (req.body.category !== undefined) {
      updates.category = (str(req.body.category) || 'General').slice(0, 40);
    }
    if (req.body.order !== undefined && Number.isFinite(Number(req.body.order))) {
      updates.order = Number(req.body.order);
    }
    if (req.body.isPublished !== undefined) {
      updates.isPublished = Boolean(req.body.isPublished);
    }

    const faq = await FaqItem.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!faq) return bad(res, 'FAQ item not found.', 404);

    return res.status(200).json({ success: true, faq });
  } catch (e) {
    next(e);
  }
};

exports.deleteFaq = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid FAQ ID.');

    const deleted = await FaqItem.findByIdAndDelete(id);
    if (!deleted) return bad(res, 'FAQ item not found.', 404);

    return res.status(200).json({ success: true, message: 'FAQ item deleted.' });
  } catch (e) {
    next(e);
  }
};

// ========================================================
// Support Tickets
// ========================================================
exports.createTicket = async (req, res, next) => {
  try {
    const subject = str(req.body.subject);
    const message = str(req.body.message);
    const category = str(req.body.category) || 'other';
    if (!subject || !message) return bad(res, 'Subject and message are required.');
    if (subject.length > 140) return bad(res, 'Subject must be 140 characters or fewer.');
    if (message.length > 2000) return bad(res, 'Message must be 2000 characters or fewer.');
    if (!TICKET_CATEGORIES.includes(category)) return bad(res, 'Invalid ticket category.');

    const ticket = await SupportTicket.create({
      user: req.user._id,
      subject,
      message,
      category,
      status: 'open'
    });
    return res.status(201).json({ success: true, ticket });
  } catch (e) {
    next(e);
  }
};

exports.listTickets = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'moderator';
    const mine = req.query.mine === 'true';
    const status = str(req.query.status);

    const query = {};
    if (!isAdmin || mine) {
      query.user = req.user._id;
    }
    if (status && status !== 'all') {
      if (!TICKET_STATUSES.includes(status)) return bad(res, 'Invalid ticket status filter.');
      query.status = status;
    }

    const tickets = await SupportTicket.find(query)
      .populate('user', 'fullName email matricNumber level verificationStatus')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: tickets.length,
      tickets
    });
  } catch (e) {
    next(e);
  }
};

exports.updateTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid ticket ID.');

    const ticket = await SupportTicket.findById(id);
    if (!ticket) return bad(res, 'Support ticket not found.', 404);

    const updates = {};
    let notifyMessage = null;

    if (req.body.status !== undefined) {
      const nextStatus = str(req.body.status);
      if (!TICKET_STATUSES.includes(nextStatus)) {
        return bad(res, `Invalid status. Must be one of: ${TICKET_STATUSES.join(', ')}.`);
      }
      updates.status = nextStatus;
      if (nextStatus === 'resolved' || nextStatus === 'closed') {
        updates.resolvedAt = new Date();
      }
      notifyMessage = `Your support ticket "${ticket.subject}" is now marked ${nextStatus.replace('_', ' ')}.`;
    }

    if (req.body.adminResponse !== undefined) {
      const responseText = str(req.body.adminResponse);
      if (responseText.length > 2000) return bad(res, 'Admin response must be 2000 characters or fewer.');
      updates.adminResponse = responseText;
      updates.respondedBy = req.user._id;
      updates.respondedAt = new Date();
      if (responseText) {
        notifyMessage = `An admin replied to your support ticket "${ticket.subject}".`;
      }
    }

    if (Object.keys(updates).length === 0) {
      return bad(res, 'No valid ticket updates provided.');
    }

    const updated = await SupportTicket.findByIdAndUpdate(id, { $set: updates }, { new: true })
      .populate('user', 'fullName email matricNumber level verificationStatus');

    if (notifyMessage && ticket.user) {
      await sendNotification({
        recipient: ticket.user,
        sender: req.user._id,
        type: 'support_update',
        message: notifyMessage
      }).catch(() => {});
    }

    return res.status(200).json({ success: true, ticket: updated });
  } catch (e) {
    next(e);
  }
};

// ========================================================
// Feedback
// ========================================================
exports.createFeedback = async (req, res, next) => {
  try {
    const message = str(req.body.message);
    const type = str(req.body.type) || 'suggestion';
    if (!message) return bad(res, 'Feedback message is required.');
    if (message.length > 2000) return bad(res, 'Feedback message must be 2000 characters or fewer.');
    if (!FEEDBACK_TYPES.includes(type)) return bad(res, 'Invalid feedback type.');

    const doc = { user: req.user._id, type, message, status: 'new' };
    if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== '') {
      const r = Number(req.body.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return bad(res, 'Rating must be a whole number from 1 to 5.');
      }
      doc.rating = r;
    }

    const feedback = await Feedback.create(doc);
    return res.status(201).json({ success: true, feedback });
  } catch (e) {
    next(e);
  }
};

exports.listFeedback = async (req, res, next) => {
  try {
    const status = str(req.query.status);
    const type = str(req.query.type);

    const query = {};
    if (status && status !== 'all') {
      if (!FEEDBACK_STATUSES.includes(status)) return bad(res, 'Invalid feedback status filter.');
      query.status = status;
    }
    if (type && type !== 'all') {
      if (!FEEDBACK_TYPES.includes(type)) return bad(res, 'Invalid feedback type filter.');
      query.type = type;
    }

    const feedback = await Feedback.find(query)
      .populate('user', 'fullName email matricNumber level')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: feedback.length,
      feedback
    });
  } catch (e) {
    next(e);
  }
};

exports.updateFeedback = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid feedback ID.');

    const updates = {};
    if (req.body.status !== undefined) {
      const nextStatus = str(req.body.status);
      if (!FEEDBACK_STATUSES.includes(nextStatus)) {
        return bad(res, `Invalid status. Must be one of: ${FEEDBACK_STATUSES.join(', ')}.`);
      }
      updates.status = nextStatus;
    }
    if (req.body.adminNote !== undefined) {
      updates.adminNote = str(req.body.adminNote).slice(0, 1000);
    }
    if (Object.keys(updates).length === 0) {
      return bad(res, 'No valid feedback updates provided.');
    }

    const feedback = await Feedback.findByIdAndUpdate(id, { $set: updates }, { new: true })
      .populate('user', 'fullName email matricNumber level');
    if (!feedback) return bad(res, 'Feedback item not found.', 404);

    return res.status(200).json({ success: true, feedback });
  } catch (e) {
    next(e);
  }
};
