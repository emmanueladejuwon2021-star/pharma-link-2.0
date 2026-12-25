import { parseJsonResponse } from './http';

function authHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchConversations({ token }) {
  const res = await fetch('/api/messages/conversations', { headers: authHeaders(token) });
  return parseJsonResponse(res, 'Failed to load conversations');
}

export async function fetchUnreadMessagesCount({ token }) {
  const res = await fetch('/api/messages/unread-count', { headers: authHeaders(token) });
  return parseJsonResponse(res, 'Failed to load unread count');
}

export async function startConversation(recipientId, { token }) {
  const res = await fetch('/api/messages/conversations', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ recipientId })
  });
  return parseJsonResponse(res, 'Could not start conversation');
}

export async function fetchChatMessages(conversationId, { token }) {
  const res = await fetch(`/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`, {
    headers: authHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to load messages');
}

export async function sendChatMessage(conversationId, { text, attachment }, { token }) {
  const res = await fetch(`/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ text, attachment })
  });
  return parseJsonResponse(res, 'Failed to send message');
}

export async function updateChatWallpaper(conversationId, { type, value }, { token }) {
  const res = await fetch(`/api/messages/conversations/${encodeURIComponent(conversationId)}/wallpaper`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ type, value })
  });
  return parseJsonResponse(res, 'Failed to update wallpaper');
}

export async function deleteChatMessage(messageId, scope = 'me', { token }) {
  const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}?scope=${encodeURIComponent(scope)}`, {
    method: 'DELETE',
    headers: authHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to delete message');
}

export async function deleteChatConversation(conversationId, { token }) {
  const res = await fetch(`/api/messages/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    headers: authHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to delete conversation');
}

export async function editChatMessage(messageId, text, { token }) {
  const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ text })
  });
  return parseJsonResponse(res, 'Failed to edit message');
}

export async function sendTypingPing(conversationId, isTyping, { token }) {
  return fetch(`/api/messages/conversations/${encodeURIComponent(conversationId)}/typing`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ isTyping })
  }).catch(() => {});
}
