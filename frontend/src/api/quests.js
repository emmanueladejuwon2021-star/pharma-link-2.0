import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchActiveQuests({ token } = {}) {
  const res = await fetch(`${API_BASE}/quests`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch quests');
}

export async function fetchCompletedQuests({ token } = {}) {
  const res = await fetch(`${API_BASE}/quests/completed`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch completed quests');
}

export async function submitQuestAttempt(questId, answers, { token } = {}) {
  const res = await fetch(`${API_BASE}/quests/${questId}/attempt`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ answers })
  });
  return parseJsonResponse(res, 'Failed to submit quest attempt');
}
