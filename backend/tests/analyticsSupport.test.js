require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const request = require('supertest');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const app = require('../src/app');
const User = require('../src/models/User');
const Post = require('../src/models/Post');
const Report = require('../src/models/Report');
const FaqItem = require('../src/models/FaqItem');
const SupportTicket = require('../src/models/SupportTicket');
const Feedback = require('../src/models/Feedback');

jest.setTimeout(60000);


beforeAll(async () => {
  await connectDatabase(':memory:');
}, 120000);

afterAll(async () => {
  await User.deleteMany({});
  await Post.deleteMany({});
  await Report.deleteMany({});
  await FaqItem.deleteMany({});
  await SupportTicket.deleteMany({});
  await Feedback.deleteMany({});
  await disconnectDatabase();
  
});

beforeEach(async () => {
  await User.deleteMany({});
  await Post.deleteMany({});
  await Report.deleteMany({});
  await FaqItem.deleteMany({});
  await SupportTicket.deleteMany({});
  await Feedback.deleteMany({});
});


let n = 0;
async function mk(role = 'student') {
  n += 1;
  const res = await request(app).post('/api/auth/register').send({
    fullName: 'Test User', email: `u${n}${Date.now()}@live.unilag.edu.ng`,
    matricNumber: `19080${String(n).padStart(4, '0')}`, level: '300L', password: 'StrongPassword123!'
  });
  const id = res.body.user._id || res.body.user.id;
  await User.findByIdAndUpdate(id, { verificationStatus: 'verified', role });
  return { token: res.body.token, id };
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('EPIC-022 Analytics', () => {
  it('rejects unauthenticated and non-admin users', async () => {
    const s = await mk();
    const m = await mk('moderator');
    expect((await request(app).get('/api/analytics/summary')).status).toBe(401);
    expect((await request(app).get('/api/analytics/summary').set(auth(s.token))).status).toBe(403);
    expect((await request(app).get('/api/analytics/export').set(auth(m.token))).status).toBe(403);
  });

  it('returns real aggregate stats, time series and CSV for admin', async () => {
    const a = await mk('admin');
    const s = await mk();
    await Post.create({ author: s.id, title: 'Hello post', content: 'Some content here for post', category: 'general', level: '300L', department: 'Pharmaceutics' }).catch(() => {});
    const sum = await request(app).get('/api/analytics/summary').set(auth(a.token));
    expect(sum.status).toBe(200);
    expect(sum.body.summary.users.total).toBe(2);
    expect(sum.body.summary.users.byRole.admin).toBe(1);
    expect(sum.body.summary.users.byVerificationStatus.verified).toBe(2);

    const ts = await request(app).get('/api/analytics/timeseries?metric=users&days=7').set(auth(a.token));
    expect(ts.status).toBe(200);
    expect(ts.body.points).toHaveLength(7);
    expect(ts.body.points.reduce((x, p) => x + p.count, 0)).toBe(2);
    expect((await request(app).get('/api/analytics/timeseries?metric=bogus').set(auth(a.token))).status).toBe(400);

    const csv = await request(app).get('/api/analytics/export?dataset=summary').set(auth(a.token));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('section,metric,value');
    expect(csv.text).toContain('users,total,2');
    const csv2 = await request(app).get('/api/analytics/export?dataset=users&days=3').set(auth(a.token));
    expect(csv2.text.split('\r\n').filter(Boolean)).toHaveLength(4);
    expect((await request(app).get('/api/analytics/export?dataset=x').set(auth(a.token))).status).toBe(400);
  });
});

describe('EPIC-023 Help, Support and Feedback', () => {
  it('manages FAQs with admin-only writes', async () => {
    const a = await mk('admin');
    const s = await mk();
    const body = { question: 'How do I verify?', answer: 'Upload your ID.', category: 'Verification' };
    expect((await request(app).post('/api/support/faqs').set(auth(s.token)).send(body)).status).toBe(403);
    expect((await request(app).post('/api/support/faqs').set(auth(a.token)).send({ question: 'x' })).status).toBe(400);
    const c = await request(app).post('/api/support/faqs').set(auth(a.token)).send(body);
    expect(c.status).toBe(201);
    await request(app).post('/api/support/faqs').set(auth(a.token)).send({ ...body, question: 'Hidden', isPublished: false });
    const list = await request(app).get('/api/support/faqs').set(auth(s.token));
    expect(list.body.faqs).toHaveLength(1);
    expect((await request(app).get('/api/support/faqs?q=verify').set(auth(s.token))).body.faqs).toHaveLength(1);
    const up = await request(app).patch(`/api/support/faqs/${c.body.faq._id}`).set(auth(a.token)).send({ answer: 'New' });
    expect(up.body.faq.answer).toBe('New');
    expect((await request(app).delete(`/api/support/faqs/${c.body.faq._id}`).set(auth(a.token))).status).toBe(200);
  });

  it('runs the ticket workflow and isolates users', async () => {
    const a = await mk('admin');
    const s1 = await mk();
    const s2 = await mk();
    expect((await request(app).post('/api/support/tickets').set(auth(s1.token)).send({ subject: '' })).status).toBe(400);
    const t = await request(app).post('/api/support/tickets').set(auth(s1.token)).send({ subject: 'Help', message: 'Cannot login', category: 'account' });
    expect(t.status).toBe(201);
    expect(t.body.ticket.status).toBe('open');
    expect((await request(app).get('/api/support/tickets').set(auth(s1.token))).body.tickets).toHaveLength(1);
    expect((await request(app).get('/api/support/tickets').set(auth(s2.token))).body.tickets).toHaveLength(0);
    expect((await request(app).get('/api/support/tickets').set(auth(a.token))).body.tickets).toHaveLength(1);
    const id = t.body.ticket._id;
    expect((await request(app).patch(`/api/support/tickets/${id}`).set(auth(s1.token)).send({ status: 'closed' })).status).toBe(403);
    expect((await request(app).patch(`/api/support/tickets/${id}`).set(auth(a.token)).send({ status: 'nope' })).status).toBe(400);
    const p = await request(app).patch(`/api/support/tickets/${id}`).set(auth(a.token)).send({ status: 'in_progress', adminResponse: 'Looking' });
    expect(p.body.ticket.status).toBe('in_progress');
    const r = await request(app).patch(`/api/support/tickets/${id}`).set(auth(a.token)).send({ status: 'resolved' });
    expect(r.body.ticket.resolvedAt).toBeTruthy();
    expect((await request(app).patch(`/api/support/tickets/${id}`).set(auth(a.token)).send({ status: 'open' })).status).toBe(400);
    expect((await request(app).get('/api/support/tickets?status=resolved').set(auth(a.token))).body.tickets).toHaveLength(1);
  });

  it('accepts feedback and lets only admin triage it', async () => {
    const a = await mk('admin');
    const s = await mk();
    expect((await request(app).post('/api/support/feedback').set(auth(s.token)).send({ message: 'Nice', rating: 9 })).status).toBe(400);
    const f = await request(app).post('/api/support/feedback').set(auth(s.token)).send({ message: 'Nice app', rating: 5, type: 'compliment' });
    expect(f.status).toBe(201);
    expect((await request(app).get('/api/support/feedback').set(auth(s.token))).status).toBe(403);
    const l = await request(app).get('/api/support/feedback?status=new').set(auth(a.token));
    expect(l.body.feedback).toHaveLength(1);
    const u = await request(app).patch(`/api/support/feedback/${f.body.feedback._id}`).set(auth(a.token)).send({ status: 'reviewed', adminNote: 'Thanks' });
    expect(u.body.feedback.status).toBe('reviewed');
    expect((await request(app).patch(`/api/support/feedback/${f.body.feedback._id}`).set(auth(a.token)).send({ status: 'zzz' })).status).toBe(400);
  });
});
