// Shared helpers for Daily Dose quizzes (EPIC-019) and Side Quests (EPIC-020).

const LAGOS_OFFSET_MS = 60 * 60 * 1000; // Africa/Lagos is UTC+1, no DST

function dateKey(date = new Date()) {
  return new Date(date.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

function previousDateKey(key) {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function isValidDateKey(key) {
  return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(Date.parse(key));
}

/** Validate admin-authored questions. Returns { error } or { questions }. */
function validateQuestions(raw, { min = 1, max = 20 } = {}) {
  if (!Array.isArray(raw) || raw.length < min || raw.length > max) {
    return { error: `Provide between ${min} and ${max} questions.` };
  }
  const questions = [];
  for (let i = 0; i < raw.length; i += 1) {
    const q = raw[i] || {};
    const text = typeof q.text === 'string' ? q.text.trim() : '';
    if (!text) return { error: `Question ${i + 1}: text is required.` };
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) {
      return { error: `Question ${i + 1}: provide 2 to 6 options.` };
    }
    const options = q.options.map((o) => (typeof o === 'string' ? o.trim() : ''));
    if (options.some((o) => !o)) return { error: `Question ${i + 1}: options cannot be empty.` };
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
      return { error: `Question ${i + 1}: options must be unique.` };
    }
    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= options.length) {
      return { error: `Question ${i + 1}: correctIndex must point to an option.` };
    }
    questions.push({
      text,
      options,
      correctIndex: q.correctIndex,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : ''
    });
  }
  return { questions };
}

/** Strip answers so nothing leaks to students before/while attempting. */
function publicQuestions(questions) {
  return questions.map((q) => ({ _id: q._id, text: q.text, options: q.options }));
}

/** Server-side scoring. answers: array of option indexes (null = skipped). */
function scoreAnswers(questions, answers) {
  if (!Array.isArray(answers) || answers.length !== questions.length) {
    return { error: `Answers must be an array of ${questions.length} entries.` };
  }
  let score = 0;
  const review = [];
  for (let i = 0; i < questions.length; i += 1) {
    const a = answers[i];
    if (a !== null && (!Number.isInteger(a) || a < 0 || a >= questions[i].options.length)) {
      return { error: `Answer ${i + 1} is not a valid option.` };
    }
    const correct = a === questions[i].correctIndex;
    if (correct) score += 1;
    review.push({
      questionId: questions[i]._id,
      selected: a,
      correct,
      correctIndex: questions[i].correctIndex,
      explanation: questions[i].explanation
    });
  }
  return { score, total: questions.length, review };
}

/** Best-effort points award; never fails the attempt. */
async function safeAward(userId, action, meta) {
  try {
    // eslint-disable-next-line global-require
    const svc = require('./pointsService');
    if (svc && typeof svc.awardPoints === 'function') {
      return (await svc.awardPoints(userId, action, meta)) || null;
    }
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') console.error('awardPoints failed:', err.message);
  }
  return null;
}

module.exports = {
  dateKey,
  previousDateKey,
  isValidDateKey,
  validateQuestions,
  publicQuestions,
  scoreAnswers,
  safeAward
};
