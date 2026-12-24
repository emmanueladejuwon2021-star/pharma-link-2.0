import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import FeedSection from './components/FeedSection';
import PeerProfileModal from './components/PeerProfileModal';

const verifiedUser = {
  _id: 'u1',
  fullName: 'Chioma Okeke',
  level: '300L',
  department: 'PCH',
  verificationStatus: 'verified',
  role: 'student'
};

const samplePost = {
  _id: 'p1',
  title: 'Pharmacokinetics Notes',
  content: 'Check #CPH401 clearance equations.',
  category: 'Academic Discussion',
  level: '300L',
  department: 'CPH',
  courseCode: 'CPH 401',
  tags: ['cph401'],
  isPinned: false,
  likesCount: 4,
  repliesCount: 1,
  reLinksCount: 1,
  viewsCount: 10,
  hasLiked: false,
  hasReLinked: false,
  hasBookmarked: false,
  isEdited: false,
  createdAt: new Date().toISOString(),
  author: {
    _id: 'u2',
    fullName: 'Babatunde Fashola',
    level: '400L',
    department: 'CPH',
    verificationStatus: 'verified',
    role: 'student'
  },
  isAuthor: false
};

describe('FeedSection & PeerProfileModal improvements', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces 3-char minimum on quick composer and disables double-click on like', async () => {
    let likeCalls = 0;
    let resolveLike;
    global.fetch = vi.fn((url, opts = {}) => {
      if (url.includes('/api/posts/p1/like') && opts.method === 'POST') {
        likeCalls += 1;
        return new Promise((resolve) => {
          resolveLike = () =>
            resolve({
              ok: true,
              json: async () => ({ success: true, liked: true, likesCount: 5 })
            });
        });
      }
      if (url.startsWith('/api/posts')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, posts: [samplePost], pagination: { page: 1, totalPages: 1 } })
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });

    render(<FeedSection user={verifiedUser} token="jwt-token" />);

    const textarea = await screen.findByTestId('quick-composer-textarea');
    const submitBtn = screen.getByTestId('quick-composer-submit');
    expect(submitBtn).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Hi' } });
    expect(screen.getByText('Min 3 chars')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Valid post text' } });
    expect(submitBtn).not.toBeDisabled();

    const likeBtn = await screen.findByTestId('like-btn-p1');
    fireEvent.click(likeBtn);
    fireEvent.click(likeBtn);
    expect(likeCalls).toBe(1);

    resolveLike();
    await waitFor(() => {
      expect(screen.getByTestId('like-btn-p1')).toHaveTextContent('5');
    });
  });

  it('supports nested comment reply, edit, and two-step delete confirmation', async () => {
    const initialComment = {
      _id: 'c1',
      post: 'p1',
      content: 'Original peer reply',
      author: { _id: 'u1', fullName: 'Chioma Okeke', level: '300L', verificationStatus: 'verified' },
      isAuthor: true,
      isDeleted: false,
      likesCount: 0,
      hasLiked: false,
      createdAt: new Date().toISOString()
    };

    global.fetch = vi.fn((url, opts = {}) => {
      if (url === '/api/posts/p1/comments' && !opts.method) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, comments: [initialComment] }) });
      }
      if (url === '/api/posts/p1/comments/c1' && opts.method === 'PATCH') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, comment: { ...initialComment, content: 'Edited peer reply', isEdited: true } })
        });
      }
      if (url === '/api/posts/p1/comments' && opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            comment: {
              _id: 'c2',
              post: 'p1',
              parentComment: body.parentCommentId,
              content: body.content,
              author: { _id: 'u1', fullName: 'Chioma Okeke', level: '300L', verificationStatus: 'verified' },
              isAuthor: true,
              isDeleted: false,
              likesCount: 0,
              createdAt: new Date().toISOString()
            }
          })
        });
      }
      if (url === '/api/posts/p1/comments/c1' && opts.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true, posts: [samplePost], pagination: { page: 1, totalPages: 1 } })
      });
    });

    render(<FeedSection user={verifiedUser} token="jwt-token" />);

    const toggleBtn = await screen.findByTestId('toggle-comments-p1');
    fireEvent.click(toggleBtn);

    expect(await screen.findByTestId('comment-card-c1')).toBeInTheDocument();

    // Edit comment
    fireEvent.click(screen.getByTestId('edit-comment-c1'));
    fireEvent.change(screen.getByTestId('edit-comment-input-c1'), { target: { value: 'Edited peer reply' } });
    fireEvent.click(screen.getByTestId('save-comment-edit-c1'));
    await waitFor(() => {
      expect(screen.getByTestId('comment-card-c1')).toHaveTextContent('Edited peer reply');
    });

    // Reply to comment
    fireEvent.click(screen.getByTestId('reply-comment-c1'));
    expect(screen.getByTestId('replying-to-banner-p1')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('comment-input-p1'), { target: { value: 'Nested child reply' } });
    fireEvent.click(screen.getByTestId('submit-comment-btn-p1'));
    expect(await screen.findByTestId('comment-card-c2')).toBeInTheDocument();

    // Two-step delete confirmation
    fireEvent.click(screen.getByTestId('delete-comment-c1'));
    expect(screen.getByTestId('confirm-delete-comment-c1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-delete-comment-c1'));
    expect(await screen.findByText('[This comment was deleted]')).toBeInTheDocument();
  });

  it('opens PeerProfileModal and toggles follow status', async () => {
    global.fetch = vi.fn((url, opts = {}) => {
      if (url === '/api/profile/u2' && !opts.method) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            profile: {
              _id: 'u2',
              fullName: 'Babatunde Fashola',
              level: '400L',
              department: 'CPH',
              bio: 'Clinical pharmacy enthusiast',
              interests: ['PK/PD'],
              verificationStatus: 'verified',
              isFollowing: false,
              stats: { followersCount: 5, followingCount: 3, postsCount: 2, materialsCount: 1, reputationPoints: 25 }
            }
          })
        });
      }
      if (url === '/api/profile/u2/follow' && opts.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, isFollowing: true }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });

    render(
      <PeerProfileModal
        isOpen={true}
        onClose={() => {}}
        peer={samplePost.author}
        currentUser={verifiedUser}
        token="jwt-token"
      />
    );

    expect(await screen.findByText('Clinical pharmacy enthusiast')).toBeInTheDocument();
    expect(screen.getByTestId('peer-followers-count')).toHaveTextContent('5');

    fireEvent.click(screen.getByTestId('peer-follow-btn-u2'));
    await waitFor(() => {
      expect(screen.getByTestId('peer-follow-btn-u2')).toHaveTextContent('Following');
      expect(screen.getByTestId('peer-followers-count')).toHaveTextContent('6');
    });
  });
});
