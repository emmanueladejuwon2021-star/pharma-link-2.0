import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchMyGamification({ historyLimit = 15, token } = {}) {
  const res = await fetch(`${API_BASE}/gamification/me?historyLimit=${historyLimit}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to load points and badges');
}

export async function fetchLeaderboard({ period = 'all-time', level = '', limit = 20, token } = {}) {
  const params = new URLSearchParams();
  if (period) params.set('period', period);
  if (level) params.set('level', level);
  if (limit) params.set('limit', String(limit));

  const res = await fetch(`${API_BASE}/gamification/leaderboard?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to load leaderboard');
}
