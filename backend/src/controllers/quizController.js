const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const QuizStreak = require('../models/QuizStreak');
const { ELIGIBLE_LEVELS } = require('@pharmalink/shared');
const {
  dateKey,
  previousDateKey,
  isValidDateKey,
  validateQuestions,
  publicQuestions,
  scoreAnswers,
  safeAward
} = require('../services/quizEngine');

const isObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id));

function levelFilter(user) {
  return { $in: ['All Levels', user.level] };
}

function streakView(s) {
  return {
    currentStreak: s ? s.currentStreak : 0,
    longestStreak: s ? s.longestStreak : 0,
    lastDateKey: s ? s.lastDateKey : '',
    totalAttempts: s ? s.totalAttempts : 0
  };
}

/** Current streak is only live if the last attempt was today or yesterday. */
function liveStreak(s) {
  const view = streakView(s);
  const today = dateKey();
  if (view.lastDateKey !== today && view.lastDateKey !== previousDateKey(today)) {
    view.currentStreak = 0;
  }
  return view;
}

async function getToday(req, res, next) {
  try {
    const today = dateKey();
    const quizzes = await Quiz.find({
      status: 'published',
      dateKey: today,
      targetLevels: levelFilter(req.user)
    }).sort({ createdAt: 1 });
    const attempt = await QuizAttempt.findOne({ user: req.user._id, dateKey: today });
    const streak = await QuizStreak.findOne({ user: req.user._id });

    const items = quizzes.map((q) => {
      const done = attempt && String(attempt.quiz) === String(q._id);
      return {
        _id: q._id,
        title: q.title,
        topic: q.topic,
        dateKey: q.dateKey,
        questionCount: q.questions.length,
        attempted: Boolean(done),
        score: done ? attempt.score : undefined,
        total: done ? attempt.total : undefined,
        // Questions (without answers) only while the daily attempt is still available
        questions: attempt ? undefined : publicQuestions(q.questions)
      };
    });

    res.json({
      success: true,
      dateKey: today,
      attemptedToday: Boolean(attempt),
      quizzes: items,
      streak: liveStreak(streak)
    });
  } catch (err) {
    next(err);
  }
}

async function attemptQuiz(req, res, next) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid quiz id.' });

    const quiz = await Quiz.findById(id);
    const today = dateKey();
    if (
      !quiz ||
      quiz.status !== 'published' ||
      !['All Levels', req.user.level].some((l) => quiz.targetLevels.includes(l))
    ) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }
    if (quiz.dateKey !== today) {
      return res.status(400).json({ success: false, message: "Only today's Daily Dose quiz can be attempted." });
    }

    const result = scoreAnswers(quiz.questions, req.body && req.body.answers);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    let attempt;
    try {
      attempt = await QuizAttempt.create({
        user: req.user._id,
        quiz: quiz._id,
        dateKey: today,
        answers: req.body.answers.map((a) => (a === null ? -1 : a)),
        score: result.score,
        total: result.total
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ success: false, message: "You've already taken today's Daily Dose." });
      }
      throw err;
    }

    // Streak update (attempt creation is guarded by the unique index, so this runs once/day)
    const prev = await QuizStreak.findOne({ user: req.user._id });
    const continued = prev && prev.lastDateKey === previousDateKey(today);
    const current = continued ? prev.currentStreak + 1 : 1;
    const streak = await QuizStreak.findOneAndUpdate(
      { user: req.user._id },
      {
        $set: {
          currentStreak: current,
          longestStreak: Math.max(prev ? prev.longestStreak : 0, current),
          lastDateKey: today
        },
        $inc: { totalAttempts: 1 }
      },
      { upsert: true, new: true }
    );

    const points = await safeAward(req.user._id, 'quiz_completed', {
      quizId: String(quiz._id),
      score: result.score,
      total: result.total,
      streak: current
    });

    res.status(201).json({
      success: true,
      score: result.score,
      total: result.total,
      review: result.review,
      attemptId: attempt._id,
      streak: streakView(streak),
      points
    });
  } catch (err) {
    next(err);
  }
}

async function getStreak(req, res, next) {
  try {
    const streak = await QuizStreak.findOne({ user: req.user._id });
    res.json({ success: true, streak: liveStreak(streak) });
  } catch (err) {
    next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const attempts = await QuizAttempt.find({ user: req.user._id })
      .sort({ dateKey: -1 })
      .limit(30)
      .populate('quiz', 'title topic');
    res.json({
      success: true,
      attempts: attempts.map((a) => ({
        _id: a._id,
        dateKey: a.dateKey,
        score: a.score,
        total: a.total,
        quiz: a.quiz ? { _id: a.quiz._id, title: a.quiz.title, topic: a.quiz.topic } : null
      }))
    });
  } catch (err) {
    next(err);
  }
}

// ---------- Admin authoring ----------

function parseQuizBody(body, partial = false) {
  const out = {};
  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) return { error: 'Title is required.' };
    out.title = body.title.trim();
  }
  if (body.topic !== undefined) out.topic = String(body.topic).trim();
  if (!partial || body.dateKey !== undefined) {
    if (!isValidDateKey(body.dateKey)) return { error: 'dateKey must be YYYY-MM-DD.' };
    out.dateKey = body.dateKey;
  }
  if (body.targetLevels !== undefined) {
    const lv = body.targetLevels;
    if (!Array.isArray(lv) || !lv.length || lv.some((l) => ![...ELIGIBLE_LEVELS, 'All Levels'].includes(l))) {
      return { error: 'Invalid target levels.' };
    }
    out.targetLevels = lv;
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
    const quizzes = await Quiz.find().sort({ dateKey: -1, createdAt: -1 }).limit(100);
    res.json({ success: true, quizzes });
  } catch (err) {
    next(err);
  }
}

async function adminCreate(req, res, next) {
  try {
    const parsed = parseQuizBody(req.body || {});
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    const quiz = await Quiz.create({ ...parsed.data, createdBy: req.user._id });
    res.status(201).json({ success: true, quiz });
  } catch (err) {
    next(err);
  }
}

async function adminUpdate(req, res, next) {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quiz id.' });
    const parsed = parseQuizBody(req.body || {}, true);
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found.' });
    if (parsed.data.questions && (await QuizAttempt.exists({ quiz: quiz._id }))) {
      return res.status(409).json({
        success: false,
        message: 'Questions cannot be changed after students have attempted this quiz.'
      });
    }
    quiz.set(parsed.data);
    await quiz.save();
    res.json({ success: true, quiz });
  } catch (err) {
    next(err);
  }
}

async function adminDelete(req, res, next) {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quiz id.' });
    if (await QuizAttempt.exists({ quiz: req.params.id })) {
      return res.status(409).json({ success: false, message: 'Quiz has attempts; unpublish it instead.' });
    }
    const quiz = await Quiz.findByIdAndDelete(req.params.id);
    if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { getToday, attemptQuiz, getStreak, getHistory, adminList, adminCreate, adminUpdate, adminDelete };
