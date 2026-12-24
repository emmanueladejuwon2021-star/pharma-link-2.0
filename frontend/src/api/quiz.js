import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchTodayQuiz({ token } = {}) {
  const res = await fetch(`${API_BASE}/quizzes/today`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, "Failed to fetch today's quiz");
}

export async function submitQuizAttempt(quizId, answers, { token } = {}) {
  const res = await fetch(`${API_BASE}/quizzes/${quizId}/attempt`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ answers })
  });
  return parseJsonResponse(res, 'Failed to submit quiz attempt');
}

export async function fetchQuizStreak({ token } = {}) {
  const res = await fetch(`${API_BASE}/quizzes/streak`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch quiz streak');
}

export async function fetchQuizHistory({ token } = {}) {
  const res = await fetch(`${API_BASE}/quizzes/history`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch quiz history');
}
