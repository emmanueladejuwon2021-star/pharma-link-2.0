import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

// ---- FAQ ----
export async function fetchFaqs({ q, category, all = false, token } = {}) {
  const params = new URLSearchParams();
  if (q) params.append('q', q);
  if (category) params.append('category', category);
  if (all) params.append('all', 'true');

  const res = await fetch(`${API_BASE}/support/faqs?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch FAQs');
}

export async function createFaq(payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/faqs`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to create FAQ');
}

export async function updateFaq(id, payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/faqs/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to update FAQ');
}

export async function deleteFaq(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/faqs/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to delete FAQ');
}

// ---- Tickets ----
export async function createSupportTicket(payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/tickets`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to submit support ticket');
}

export async function fetchSupportTickets({ status, mine = false, token } = {}) {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (mine) params.append('mine', 'true');

  const res = await fetch(`${API_BASE}/support/tickets?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch support tickets');
}

export async function updateSupportTicket(id, payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/tickets/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to update support ticket');
}

// ---- Feedback ----
export async function submitFeedback(payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/feedback`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to submit feedback');
}

export async function fetchFeedback({ status, type, token } = {}) {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (type) params.append('type', type);

  const res = await fetch(`${API_BASE}/support/feedback?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch feedback');
}

export async function updateFeedback(id, payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/support/feedback/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to update feedback');
}
