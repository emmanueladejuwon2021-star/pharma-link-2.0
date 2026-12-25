import { parseJsonResponse } from './http';

const API_BASE = '/api';

export async function fetchFeed(token, filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '' && val !== 'all' && val !== 'All Levels') {
      params.append(key, String(val));
    }
  });

  const queryStr = params.toString();
  const url = `${API_BASE}/posts${queryStr ? `?${queryStr}` : ''}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch social feed');
}

export async function fetchPostById(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch post');
}

export async function createPost(token, postData) {
  const res = await fetch(`${API_BASE}/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(postData)
  });
  return parseJsonResponse(res, 'Failed to create post');
}

export async function updatePost(token, id, updateData) {
  const res = await fetch(`${API_BASE}/posts/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(updateData)
  });
  return parseJsonResponse(res, 'Failed to update post');
}

export async function deletePost(token, id, moderation = null) {
  const headers = { Authorization: `Bearer ${token}` };
  const opts = { method: 'DELETE', headers };
  if (moderation && (moderation.reason || moderation.note)) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(moderation);
  }
  const res = await fetch(`${API_BASE}/posts/${id}`, opts);
  return parseJsonResponse(res, 'Failed to delete post');
}

export async function recordPostView(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}/view`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to record view');
}

export async function togglePinPost(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}/pin`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to toggle pin');
}

export async function fetchComments(token, postId) {
  const res = await fetch(`${API_BASE}/posts/${postId}/comments`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch comments');
}

export async function createComment(token, postId, commentData) {
  const res = await fetch(`${API_BASE}/posts/${postId}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(commentData)
  });
  return parseJsonResponse(res, 'Failed to post comment');
}

export async function updateComment(token, postId, commentId, commentData) {
  const res = await fetch(`${API_BASE}/posts/${postId}/comments/${commentId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(commentData)
  });
  return parseJsonResponse(res, 'Failed to update comment');
}

export async function deleteComment(token, postId, commentId) {
  const res = await fetch(`${API_BASE}/posts/${postId}/comments/${commentId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to delete comment');
}

// Social Engagement (EPIC-009)
export async function toggleLikePost(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to toggle like');
}

export async function toggleLikeComment(token, postId, commentId) {
  const res = await fetch(`${API_BASE}/posts/${postId}/comments/${commentId}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to toggle comment like');
}

export async function toggleReLinkPost(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}/relink`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to toggle re-link');
}

export async function toggleBookmarkPost(token, id) {
  const res = await fetch(`${API_BASE}/posts/${id}/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to toggle bookmark');
}

export async function fetchBookmarks(token) {
  const res = await fetch(`${API_BASE}/bookmarks`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch bookmarks');
}
