import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchNotifications({ page = 1, limit = 20, unreadOnly = false, token } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (unreadOnly) params.set('unreadOnly', 'true');
  const res = await fetch(`${API_BASE}/notifications?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch notifications');
}

export async function fetchUnreadCount({ token } = {}) {
  const res = await fetch(`${API_BASE}/notifications/unread-count`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch unread count');
}

export async function markNotificationAsRead(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
    method: 'PATCH',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to mark notification as read');
}

export async function markAllNotificationsAsRead({ token } = {}) {
  const res = await fetch(`${API_BASE}/notifications/mark-all-read`, {
    method: 'POST',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to mark all as read');
}

export async function deleteNotification(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/notifications/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to delete notification');
}

export async function clearAllNotifications({ token } = {}) {
  const res = await fetch(`${API_BASE}/notifications`, {
    method: 'DELETE',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to clear notifications');
}
