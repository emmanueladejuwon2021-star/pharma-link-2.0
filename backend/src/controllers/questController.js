const Quest = require('../models/Quest');
const QuestAttempt = require('../models/QuestAttempt');
const { ELIGIBLE_LEVELS } = require('@pharmalink/shared');
const { validateQuestions, publicQuestions, scoreAnswers, safeAward } = require('../services/quizEngine');

const isObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id));
const LEVELS = [...ELIGIBLE_LEVELS, 'All Levels'];

function summary(q, attempt, withQuestions) {
  return {
    _id: q._id,
    title: q.title,
    description: q.description,
    difficulty: q.difficulty,
    passMark: q.passMark,
    rewardPoints: q.rewardPoints,
    startsAt: q.startsAt,
    endsAt: q.endsAt,
    questionCount: q.questions.length,
    attempted: Boolean(attempt),
    result: attempt
      ? { score: attempt.score, total: attempt.total, passed: attempt.passed, pointsAwarded: attempt.pointsAwarded }
      : undefined,
    questions: withQuestions && !attempt ? publicQuestions(q.questions) : undefined
  };
}

async function listActive(req, res, next) {
  try {
    const now = new Date();
    const quests = await Quest.find({
      status: 'published',
      startsAt: { $lte: now },
      endsAt: { $gte: now },
      targetLevels: { $in: ['All Levels', req.user.level] }
    }).sort({ endsAt: 1 });
    const attempts = await QuestAttempt.find({ user: req.user._id, quest: { $in: quests.map((q) => q._id) } });
    const byQuest = new Map(attempts.map((a) => [String(a.quest), a]));
    res.json({ success: true, quests: quests.map((q) => summary(q, byQuest.get(String(q._id)), true)) });
  } catch (err) {
    next(err);
  }
}

async function myCompleted(req, res, next) {
  try {
    const attempts = await QuestAttempt.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).populate('quest', 'title difficulty');
    res.json({
      success: true,
      completed: attempts.map((a) => ({
        _id: a._id,
        quest: a.quest ? { _id: a.quest._id, title: a.quest.title, difficulty: a.quest.difficulty } : null,
        score: a.score,
        total: a.total,
        passed: a.passed,
        pointsAwarded: a.pointsAwarded,
        createdAt: a.createdAt
      }))
    });
  } catch (err) {
    next(err);
  }
}

async function attemptQuest(req, res, next) {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quest id.' });
    const quest = await Quest.findById(req.params.id);
    const now = new Date();
    if (!quest || quest.status !== 'published' || !quest.targetLevels.some((l) => l === 'All Levels' || l === req.user.level)) {
      return res.status(404).json({ success: false, message: 'Quest not found.' });
    }
    if (now < quest.startsAt || now > quest.endsAt) {
      return res.status(400).json({ success: false, message: 'This quest is not currently open.' });
    }
    const result = scoreAnswers(quest.questions, req.body && req.body.answers);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    const passed = (result.score / result.total) * 100 >= quest.passMark;
    let attempt;
    try {
      attempt = await QuestAttempt.create({
        user: req.user._id,
        quest: quest._id,
        answers: req.body.answers.map((a) => (a === null ? -1 : a)),
        score: result.score,
        total: result.total,
        passed
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ success: false, message: "You've already attempted this quest." });
      }
      throw err;
    }

    let points = null;
    if (passed && quest.rewardPoints > 0) {
      points = await safeAward(req.user._id, 'quest_completed', {
        questId: String(quest._id),
        difficulty: quest.difficulty,
        points: quest.rewardPoints
      });
      attempt.pointsAwarded = quest.rewardPoints;
      await attempt.save();
    }

    res.status(201).json({
      success: true,
      score: result.score,
      total: result.total,
      passed,
      passMark: quest.passMark,
      pointsAwarded: attempt.pointsAwarded,
      review: passed ? result.review : result.review.map(({ questionId, selected, correct }) => ({ questionId, selected, correct })),
      points
    });
  } catch (err) {
    next(err);
  }
}

// ---------- Admin ----------

function parseQuestBody(body, partial = false) {
  const out = {};
  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) return { error: 'Title is required.' };
    out.title = body.title.trim();
  }
  if (body.description !== undefined) out.description = String(body.description).trim();
  if (body.difficulty !== undefined) {
    if (!['easy', 'medium', 'hard'].includes(body.difficulty)) return { error: 'Invalid difficulty.' };
    out.difficulty = body.difficulty;
  }
  if (body.targetLevels !== undefined) {
    if (!Array.isArray(body.targetLevels) || !body.targetLevels.length || body.targetLevels.some((l) => !LEVELS.includes(l))) {
      return { error: 'Invalid target levels.' };
    }
    out.targetLevels = body.targetLevels;
  }
  if (body.passMark !== undefined) {
    if (!Number.isFinite(body.passMark) || body.passMark < 1 || body.passMark > 100) return { error: 'passMark must be 1-100.' };
    out.passMark = body.passMark;
  }
  if (body.rewardPoints !== undefined) {
    if (!Number.isInteger(body.rewardPoints) || body.rewardPoints < 0 || body.rewardPoints > 1000) {
      return { error: 'rewardPoints must be an integer 0-1000.' };
    }
    out.rewardPoints = body.rewardPoints;
  }
  if (!partial || body.startsAt !== undefined) {
    const d = new Date(body.startsAt);
    if (Number.isNaN(d.getTime())) return { error: 'startsAt must be a valid date.' };
    out.startsAt = d;
  }
  if (!partial || body.endsAt !== undefined) {
    const d = new Date(body.endsAt);
    if (Number.isNaN(d.getTime())) return { error: 'endsAt must be a valid date.' };
    out.endsAt = d;
  }
  if (!partial || body.questions !== undefined) {
    const v = validateQuestions(body.questions, { min: 1, max: 20 });
    if (v.error) return { error: v.error };
    out.questions = v.questions;
  }
  if (body.status !== undefined) {
    if (!['draft', 'published'].includes(body.status)) return { error: 'Invalid status.' };
    out.status = body.status;
  }
  return { data: out };
}

async function adminList(req, res, next) {
  try {
    res.json({ success: true, quests: await Quest.find().sort({ createdAt: -1 }).limit(100) });
  } catch (err) {
    next(err);
  }
}

async function adminCreate(req, res, next) {
  try {
    const parsed = parseQuestBody(req.body || {});
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    if (parsed.data.endsAt <= parsed.data.startsAt) {
      return res.status(400).json({ success: false, message: 'endsAt must be after startsAt.' });
    }
    const quest = await Quest.create({ ...parsed.data, createdBy: req.user._id });
    res.status(201).json({ success: true, quest });
  } catch (err) {
    next(err);
  }
}

async function adminUpdate(req, res, next) {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quest id.' });
    const parsed = parseQuestBody(req.body || {}, true);
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    const quest = await Quest.findById(req.params.id);
    if (!quest) return res.status(404).json({ success: false, message: 'Quest not found.' });
    if (parsed.data.questions && (await QuestAttempt.exists({ quest: quest._id }))) {
      return res.status(409).json({ success: false, message: 'Questions cannot be changed after attempts exist.' });
    }
    quest.set(parsed.data);
    if (quest.endsAt <= quest.startsAt) {
      return res.status(400).json({ success: false, message: 'endsAt must be after startsAt.' });
    }
    await quest.save();
    res.json({ success: true, quest });
  } catch (err) {
    next(err);
  }
}

async function adminDelete(req, res, next) {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quest id.' });
    if (await QuestAttempt.exists({ quest: req.params.id })) {
      return res.status(409).json({ success: false, message: 'Quest has attempts; unpublish it instead.' });
    }
    const q = await Quest.findByIdAndDelete(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: 'Quest not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { listActive, myCompleted, attemptQuest, adminList, adminCreate, adminUpdate, adminDelete };
