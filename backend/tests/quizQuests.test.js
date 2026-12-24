require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const request = require('supertest');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const app = require('../src/app');
const User = require('../src/models/User');
const Quiz = require('../src/models/Quiz');
const QuizAttempt = require('../src/models/QuizAttempt');
const QuizStreak = require('../src/models/QuizStreak');
const Quest = require('../src/models/Quest');
const QuestAttempt = require('../src/models/QuestAttempt');
const PointTransaction = require('../src/models/PointTransaction');
const { dateKey, previousDateKey } = require('../src/services/quizEngine');
const { VERIFICATION_STATUS } = require('@pharmalink/shared');

jest.setTimeout(120000);

beforeAll(async () => {
  await connectDatabase(':memory:');
}, 120000);

afterAll(async () => {
  await disconnectDatabase();
  );

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Quiz.deleteMany({}),
    QuizAttempt.deleteMany({}),
    QuizStreak.deleteMany({}),
    Quest.deleteMany({}),
    QuestAttempt.deleteMany({}),
    PointTransaction.deleteMany({})
  ]);
});

let counter = 0;
async function createUser({ level = '300L', role = 'student', verified = true } = {}) {
  counter += 1;
  const res = await request(app).post('/api/auth/register').send({
    fullName: `User ${counter}`,
    email: `qq${counter}${Date.now()}@live.unilag.edu.ng`,
    matricNumber: `19081${1000 + counter}`,
    level,
    password: 'StrongPassword123!'
  });
  const id = res.body.user._id || res.body.user.id;
  await User.findByIdAndUpdate(id, {
    role,
    verificationStatus: verified ? VERIFICATION_STATUS.VERIFIED : VERIFICATION_STATUS.UNVERIFIED
  });
  return { token: res.body.token, id };
}

const sampleQuestions = [
  {
    text: 'Which organ is primarily responsible for drug metabolism?',
    options: ['Kidney', 'Liver', 'Heart', 'Lungs'],
    correctIndex: 1,
    explanation: 'Hepatic enzymes (CYP450) handle most biotransformation.'
  },
  {
    text: 'Which class does amoxicillin belong to?',
    options: ['Macrolide', 'Aminoglycoside', 'Penicillin', 'Tetracycline'],
    correctIndex: 2,
    explanation: 'Amoxicillin is a beta-lactam penicillin antibiotic.'
  }
];

describe('EPIC-019: Daily Dose Quiz System', () => {
  it('requires authentication and verification', async () => {
    expect((await request(app).get('/api/quizzes/today')).status).toBe(401);
    const unverified = await createUser({ verified: false });
    expect(
      (await request(app).get('/api/quizzes/today').set('Authorization', `Bearer ${unverified.token}`)).status
    ).toBe(403);
  });

  it('forbids students from admin authoring endpoints', async () => {
    const student = await createUser();
    expect(
      (
        await request(app)
          .post('/api/quizzes/admin')
          .set('Authorization', `Bearer ${student.token}`)
          .send({ title: 'Hack', dateKey: dateKey(), questions: sampleQuestions })
      ).status
    ).toBe(403);
  });

  it('admin creates published quiz; student fetches without answers, submits once/day, updates streak & points', async () => {
    const admin = await createUser({ role: 'admin' });
    const student = await createUser({ level: '300L' });
    const today = dateKey();

    // Seed yesterday's streak so today continues it to 2
    await QuizStreak.create({
      user: student.id,
      currentStreak: 1,
      longestStreak: 1,
      lastDateKey: previousDateKey(today),
      totalAttempts: 1
    });

    const created = await request(app)
      .post('/api/quizzes/admin')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Pharmacology Warmup',
        topic: 'PK/PD',
        dateKey: today,
        targetLevels: ['All Levels'],
        status: 'published',
        questions: sampleQuestions
      });
    expect(created.status).toBe(201);
    const quizId = created.body.quiz._id;

    // Fetch today's quiz: no correctIndex or explanation leaked
    const todayRes = await request(app)
      .get('/api/quizzes/today')
      .set('Authorization', `Bearer ${student.token}`);
    expect(todayRes.status).toBe(200);
    expect(todayRes.body.attemptedToday).toBe(false);
    expect(todayRes.body.quizzes).toHaveLength(1);
    const q0 = todayRes.body.quizzes[0].questions[0];
    expect(q0.correctIndex).toBeUndefined();
    expect(q0.explanation).toBeUndefined();

    // Invalid answer length rejected
    const badAttempt = await request(app)
      .post(`/api/quizzes/${quizId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [1] });
    expect(badAttempt.status).toBe(400);

    // Valid attempt: 1 right, 1 wrong
    const attemptRes = await request(app)
      .post(`/api/quizzes/${quizId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [1, 0] });
    expect(attemptRes.status).toBe(201);
    expect(attemptRes.body.score).toBe(1);
    expect(attemptRes.body.total).toBe(2);
    expect(attemptRes.body.review).toHaveLength(2);
    expect(attemptRes.body.review[0].correct).toBe(true);
    expect(attemptRes.body.review[1].correct).toBe(false);
    expect(attemptRes.body.streak.currentStreak).toBe(2);
    expect(attemptRes.body.streak.longestStreak).toBe(2);
    expect(attemptRes.body.points.awarded).toBe(true);

    // Second attempt same day rejected (409)
    const dupRes = await request(app)
      .post(`/api/quizzes/${quizId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [1, 2] });
    expect(dupRes.status).toBe(409);

    // Admin cannot edit questions or delete after attempt exists
    const editRes = await request(app)
      .put(`/api/quizzes/admin/${quizId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ questions: sampleQuestions });
    expect(editRes.status).toBe(409);

    const delRes = await request(app)
      .delete(`/api/quizzes/admin/${quizId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(delRes.status).toBe(409);

    // History returns the attempt
    const histRes = await request(app)
      .get('/api/quizzes/history')
      .set('Authorization', `Bearer ${student.token}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.attempts).toHaveLength(1);
    expect(histRes.body.attempts[0].score).toBe(1);

    // Streak endpoint reflects live streak
    const streakRes = await request(app)
      .get('/api/quizzes/streak')
      .set('Authorization', `Bearer ${student.token}`);
    expect(streakRes.body.streak.currentStreak).toBe(2);
  });
});

describe('EPIC-020: Side Quests and Challenges', () => {
  it('lists only active published quests without answer leakage, scores pass/fail, awards points on pass', async () => {
    const admin = await createUser({ role: 'admin' });
    const student = await createUser({ level: '300L' });
    const now = Date.now();

    const activeRes = await request(app)
      .post('/api/quests/admin')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Antibiotics Sprint',
        description: 'Test your beta-lactam knowledge.',
        difficulty: 'medium',
        passMark: 50,
        rewardPoints: 25,
        targetLevels: ['All Levels'],
        startsAt: new Date(now - 3600 * 1000).toISOString(),
        endsAt: new Date(now + 3600 * 1000).toISOString(),
        status: 'published',
        questions: sampleQuestions
      });
    expect(activeRes.status).toBe(201);
    const questId = activeRes.body.quest._id;

    // Create an expired quest that should not be listed
    await request(app)
      .post('/api/quests/admin')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Old Quest',
        startsAt: new Date(now - 7200 * 1000).toISOString(),
        endsAt: new Date(now - 3600 * 1000).toISOString(),
        status: 'published',
        questions: sampleQuestions
      });

    const listRes = await request(app)
      .get('/api/quests')
      .set('Authorization', `Bearer ${student.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.quests).toHaveLength(1);
    expect(listRes.body.quests[0].questions[0].correctIndex).toBeUndefined();
    expect(listRes.body.quests[0].questions[0].explanation).toBeUndefined();

    // Passing attempt awards rewardPoints
    const passRes = await request(app)
      .post(`/api/quests/${questId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [1, 2] });
    expect(passRes.status).toBe(201);
    expect(passRes.body.passed).toBe(true);
    expect(passRes.body.pointsAwarded).toBe(25);
    expect(passRes.body.points.awarded).toBe(true);
    expect(passRes.body.review[0].explanation).toBeTruthy();

    // Duplicate attempt rejected
    const dupRes = await request(app)
      .post(`/api/quests/${questId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [1, 2] });
    expect(dupRes.status).toBe(409);

    // Completed endpoint shows the attempt
    const compRes = await request(app)
      .get('/api/quests/completed')
      .set('Authorization', `Bearer ${student.token}`);
    expect(compRes.status).toBe(200);
    expect(compRes.body.completed).toHaveLength(1);
    expect(compRes.body.completed[0].passed).toBe(true);
  });

  it('does not award points or leak explanations when failing a quest', async () => {
    const admin = await createUser({ role: 'admin' });
    const student = await createUser();
    const now = Date.now();
    const qRes = await request(app)
      .post('/api/quests/admin')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Hard Quest',
        passMark: 100,
        rewardPoints: 50,
        startsAt: new Date(now - 1000).toISOString(),
        endsAt: new Date(now + 60000).toISOString(),
        status: 'published',
        questions: sampleQuestions
      });
    const questId = qRes.body.quest._id;
    const failRes = await request(app)
      .post(`/api/quests/${questId}/attempt`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [0, 0] });
    expect(failRes.status).toBe(201);
    expect(failRes.body.passed).toBe(false);
    expect(failRes.body.pointsAwarded).toBe(0);
    expect(failRes.body.review[0].explanation).toBeUndefined();
    expect(failRes.body.review[0].correctIndex).toBeUndefined();
  });
});
