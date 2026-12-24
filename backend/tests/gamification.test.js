require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const request = require('supertest');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const app = require('../src/app');
const User = require('../src/models/User');
const PointTransaction = require('../src/models/PointTransaction');
const UserBadge = require('../src/models/UserBadge');
const { awardPoints } = require('../src/services/pointsService');
const { VERIFICATION_STATUS } = require('@pharmalink/shared');

jest.setTimeout(120000);

beforeAll(async () => {
  await connectDatabase(':memory:');
}, 120000);

afterAll(async () => {
  await disconnectDatabase();
  );

beforeEach(async () => {
  await User.deleteMany({});
  await PointTransaction.deleteMany({});
  await UserBadge.deleteMany({});
});

let counter = 0;
async function createStudent(level = '300L') {
  counter += 1;
  const res = await request(app).post('/api/auth/register').send({
    fullName: 'Student ' + counter,
    email: `gam${counter}${Date.now()}@live.unilag.edu.ng`,
    matricNumber: '19080' + (1000 + counter),
    level,
    password: 'StrongPassword123!'
  });
  const id = res.body.user._id || res.body.user.id;
  await User.findByIdAndUpdate(id, { verificationStatus: VERIFICATION_STATUS.VERIFIED });
  return { token: res.body.token, id };
}

describe('EPIC-018/021: points, badges, leaderboards', () => {
  it('awardPoints is idempotent per target and rejects unknown actions', async () => {
    const s = await createStudent();
    const a = await awardPoints(s.id, 'post_created', { targetId: 'x1' });
    const b = await awardPoints(s.id, 'post_created', { targetId: 'x1' });
    expect(a.awarded).toBe(true);
    expect(a.points).toBe(5);
    expect(b).toMatchObject({ awarded: false, reason: 'duplicate' });
    expect((await awardPoints(s.id, 'nope', {})).awarded).toBe(false);
    const custom = await awardPoints(s.id, 'quiz_perfect', { points: 7, targetId: 'q1' });
    expect(custom.total).toBe(12);
  });

  it('awards points on post, comment, like and grants first_post badge', async () => {
    const author = await createStudent();
    const fan = await createStudent();
    const post = await request(app).post('/api/posts').set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Hello pharmacy world, studying today.', category: 'Academic Discussion' });
    expect(post.status).toBe(201);
    const postId = post.body.post._id;
    await request(app).post(`/api/posts/${postId}/comments`).set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Nice' });
    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${fan.token}`);
    // unlike + relike must not double award
    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${fan.token}`);
    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${fan.token}`);

    const me = await request(app).get('/api/gamification/me').set('Authorization', `Bearer ${author.token}`);
    expect(me.status).toBe(200);
    expect(me.body.totalPoints).toBe(6); // 5 post + 1 like
    expect(me.body.badges.find((b) => b.key === 'first_post').earned).toBe(true);
    const fanMe = await request(app).get('/api/gamification/me').set('Authorization', `Bearer ${fan.token}`);
    expect(fanMe.body.totalPoints).toBe(2);
  });

  it('requires auth', async () => {
    expect((await request(app).get('/api/gamification/leaderboard')).status).toBe(401);
  });

  it('builds all-time, weekly and per-level leaderboards', async () => {
    const a = await createStudent('200L');
    const b = await createStudent('300L');
    await awardPoints(a.id, 'material_uploaded', { targetId: 'm1' });
    await awardPoints(b.id, 'post_created', { targetId: 'p1' });
    // old transaction outside this week
    await PointTransaction.create({
      user: b.id, action: 'post_created', points: 100, dedupeKey: 'old:1',
      createdAt: new Date('2020-01-01')
    });

    const all = await request(app).get('/api/gamification/leaderboard').set('Authorization', `Bearer ${a.token}`);
    expect(all.body.entries.map((e) => e.points)).toEqual([105, 10]);
    expect(all.body.entries[0].rank).toBe(1);
    expect(all.body.me).toEqual({ rank: 2, points: 10 });

    const weekly = await request(app).get('/api/gamification/leaderboard?period=weekly').set('Authorization', `Bearer ${a.token}`);
    expect(weekly.body.entries.map((e) => e.points)).toEqual([10, 5]);

    const lvl = await request(app).get('/api/gamification/leaderboard?level=300L').set('Authorization', `Bearer ${a.token}`);
    expect(lvl.body.entries).toHaveLength(1);
    expect(lvl.body.me).toBeNull();

    const bad = await request(app).get('/api/gamification/leaderboard?level=900L').set('Authorization', `Bearer ${a.token}`);
    expect(bad.status).toBe(400);
    const badP = await request(app).get('/api/gamification/leaderboard?period=daily').set('Authorization', `Bearer ${a.token}`);
    expect(badP.status).toBe(400);
  });
});
