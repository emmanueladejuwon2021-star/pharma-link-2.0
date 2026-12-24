require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const request = require('supertest');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const app = require('../src/app');
const User = require('../src/models/User');
const Post = require('../src/models/Post');
const Comment = require('../src/models/Comment');
const Like = require('../src/models/Like');
const ReLink = require('../src/models/ReLink');
const Bookmark = require('../src/models/Bookmark');
const Follow = require('../src/models/Follow');
const Notification = require('../src/models/Notification');
const Report = require('../src/models/Report');

jest.setTimeout(60000);

beforeAll(async () => {
  await connectDatabase(':memory:');
}, 120000);

afterAll(async () => {
  await disconnectDatabase();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Post.deleteMany({}),
    Comment.deleteMany({}),
    Like.deleteMany({}),
    ReLink.deleteMany({}),
    Bookmark.deleteMany({}),
    Follow.deleteMany({}),
    Notification.deleteMany({}),
    Report.deleteMany({})
  ]);
});

describe('Feed Improvements & Edge Cases', () => {
  async function createStudent(overrides = {}) {
    const rand = Math.floor(100 + Math.random() * 899);
    const matricNumber = overrides.matricNumber || `190805${rand}`;
    const email = overrides.email || `student${rand}_${Date.now()}@live.unilag.edu.ng`;
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Adaeze Okonkwo',
      email,
      matricNumber,
      level: '300L',
      password: 'StrongPassword123!',
      ...overrides
    });
    const token = res.body.token;
    const userId = res.body.user._id || res.body.user.id;
    await User.findByIdAndUpdate(userId, {
      verificationStatus: overrides.verificationStatus || 'verified',
      role: overrides.role || 'student'
    });
    const user = await User.findById(userId);
    return { token, user };
  }

  it('decrements repliesCount (not commentsCount) when a reported comment is removed and clamps at 0', async () => {
    const author = await createStudent({ fullName: 'Author User' });
    const commenter = await createStudent({ fullName: 'Commenter User' });
    const mod = await createStudent({ fullName: 'Mod User', role: 'moderator' });

    const postRes = await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Post for moderation comment removal test' });
    const postId = postRes.body.post._id;

    const commRes = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${commenter.token}`)
      .send({ content: 'Comment to be reported and removed' });
    const commentId = commRes.body.comment._id;

    expect((await Post.findById(postId)).repliesCount).toBe(1);

    const reportRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        contentType: 'comment',
        contentId: commentId,
        reason: 'misinformation',
        description: 'Incorrect claim'
      });
    expect(reportRes.status).toBe(201);

    const resolveRes = await request(app)
      .patch(`/api/reports/${reportRes.body.report._id}/resolve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ status: 'resolved', resolutionAction: 'content_removed' });
    expect(resolveRes.status).toBe(200);

    const postAfter = await Post.findById(postId);
    expect(postAfter.repliesCount).toBe(0);
    expect(postAfter.commentsCount).toBeUndefined();
  });

  it('searches posts using level (not targetLevel), title, courseCode, #hashtag, and department', async () => {
    const student = await createStudent({ level: '300L' });

    await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        title: 'Beta Blockers Cheat Sheet',
        content: 'Short summary for exams #cardio',
        level: '300L',
        department: 'PCL',
        courseCode: 'PCL 301'
      });

    await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        title: 'Emulsion Lab Notes',
        content: 'Preparation steps #pctlab',
        level: '500L',
        department: 'PCT',
        courseCode: 'PCT 501'
      });

    const byLevel = await request(app)
      .get('/api/search?q=exams&type=posts&level=300L')
      .set('Authorization', `Bearer ${student.token}`);
    expect(byLevel.status).toBe(200);
    expect(byLevel.body.results.posts).toHaveLength(1);
    expect(byLevel.body.results.posts[0].title).toBe('Beta Blockers Cheat Sheet');

    const byTag = await request(app)
      .get('/api/search?q=%23cardio&type=posts')
      .set('Authorization', `Bearer ${student.token}`);
    expect(byTag.body.results.posts).toHaveLength(1);

    const byCourse = await request(app)
      .get('/api/search?q=PCL%20301&type=posts&department=PCL')
      .set('Authorization', `Bearer ${student.token}`);
    expect(byCourse.body.results.posts).toHaveLength(1);
  });

  it('dispatches notifications for like, relink, comment, reply (no duplicate), and follow', async () => {
    const alice = await createStudent({ fullName: 'Alice' });
    const bob = await createStudent({ fullName: 'Bob' });
    const carol = await createStudent({ fullName: 'Carol' });

    const postRes = await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ content: 'Study session tonight at 7pm!' });
    const postId = postRes.body.post._id;

    // Self-like should NOT notify
    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${alice.token}`);
    expect(await Notification.countDocuments({ recipient: alice.user._id })).toBe(0);

    // Bob likes, relinks, follows Alice
    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${bob.token}`);
    await request(app).post(`/api/posts/${postId}/relink`).set('Authorization', `Bearer ${bob.token}`);
    await request(app).post(`/api/profile/${alice.user._id}/follow`).set('Authorization', `Bearer ${bob.token}`);

    // Bob comments on Alice's post
    const bobCommentRes = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ content: 'I will be there!' });
    const bobCommentId = bobCommentRes.body.comment._id;

    // Carol replies to Bob's comment (Bob gets reply, Alice gets comment)
    await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${carol.token}`)
      .send({ content: 'Me too!', parentCommentId: bobCommentId });

    // Alice replies to her own post's comment by Bob — no self notification
    await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ content: 'Awesome, see you both!', parentCommentId: bobCommentId });

    const aliceNotifs = await Notification.find({ recipient: alice.user._id });
    const aliceTypes = aliceNotifs.map((n) => n.type).sort();
    expect(aliceTypes).toEqual(['comment', 'comment', 'follow', 'like', 'relink']);

    const bobNotifs = await Notification.find({ recipient: bob.user._id });
    expect(bobNotifs.filter((n) => n.type === 'reply')).toHaveLength(2);
  });

  it('surfaces re-linked posts from followed peers in Following feed with relinkedBy and avoids duplicates', async () => {
    const reader = await createStudent({ fullName: 'Reader' });
    const peer = await createStudent({ fullName: 'Peer Friend' });
    const stranger = await createStudent({ fullName: 'Stranger Author' });

    // Reader follows Peer, NOT Stranger
    await request(app)
      .post(`/api/profile/${peer.user._id}/follow`)
      .set('Authorization', `Bearer ${reader.token}`);

    const strangerPost = await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({ content: 'Great Pharmacology mnemonics', courseCode: 'PCL 301' });
    const postId = strangerPost.body.post._id;

    // Peer re-links Stranger's post
    await request(app)
      .post(`/api/posts/${postId}/relink`)
      .set('Authorization', `Bearer ${peer.token}`);

    const feedRes = await request(app)
      .get('/api/posts?feed=following')
      .set('Authorization', `Bearer ${reader.token}`);
    expect(feedRes.status).toBe(200);
    expect(feedRes.body.posts).toHaveLength(1);
    expect(feedRes.body.posts[0]._id).toBe(postId);
    expect(feedRes.body.posts[0].relinkedBy.fullName).toBe('Peer Friend');

    // Course code filter without space also matches
    const courseRes = await request(app)
      .get('/api/posts?courseCode=PCL301')
      .set('Authorization', `Bearer ${reader.token}`);
    expect(courseRes.body.posts).toHaveLength(1);
  });

  it('rejects replying to a deleted comment and preserves engagement flags on post update', async () => {
    const author = await createStudent({ fullName: 'Author' });
    const postRes = await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Initial text #alpha' });
    const postId = postRes.body.post._id;

    await request(app).post(`/api/posts/${postId}/like`).set('Authorization', `Bearer ${author.token}`);

    const editRes = await request(app)
      .patch(`/api/posts/${postId}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Updated text #beta', tags: ['gamma', 123, null] });
    expect(editRes.status).toBe(200);
    expect(editRes.body.post.hasLiked).toBe(true);
    expect(editRes.body.post.tags).toEqual(expect.arrayContaining(['gamma', 'beta']));

    const commRes = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Soon deleted' });
    const commentId = commRes.body.comment._id;
    await request(app)
      .delete(`/api/posts/${postId}/comments/${commentId}`)
      .set('Authorization', `Bearer ${author.token}`);

    const replyRes = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Replying to deleted', parentCommentId: commentId });
    expect(replyRes.status).toBe(404);
  });

  it('normalizes courseCode without spaces on create/update and returns incremented viewsCount on getPostById', async () => {
    const author = await createStudent({ fullName: 'Course Author' });

    const createRes = await request(app)
      .post('/api/posts')
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Notes on kinetics', courseCode: 'cph401' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.post.courseCode).toBe('CPH 401');

    const postId = createRes.body.post._id;
    const viewRes = await request(app)
      .get(`/api/posts/${postId}`)
      .set('Authorization', `Bearer ${author.token}`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.post.viewsCount).toBe(1);

    const updateRes = await request(app)
      .patch(`/api/posts/${postId}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ courseCode: 'pcl302' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.post.courseCode).toBe('PCL 302');
  });
});
