import { parseJsonResponse } from './http';

function authHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function createAdminInvite({ role, expiresInHours, label }, { token }) {
  const res = await fetch('/api/admin/invites', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ role, expiresInHours, label })
  });
  return parseJsonResponse(res, 'Failed to create invite link.');
}

export async function fetchAdminInvites({ token }) {
  const res = await fetch('/api/admin/invites', {
    method: 'GET',
    headers: authHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to load invite links.');
}

export async function revokeAdminInvite(id, { token }) {
  const res = await fetch(`/api/admin/invites/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
    headers: authHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to revoke invite link.');
}

export async function validateAdminInvite(rawToken) {
  const res = await fetch(`/api/admin/invites/validate/${encodeURIComponent(rawToken)}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' }
  });
  return parseJsonResponse(res, 'Invite link is invalid or expired.');
}

export async function redeemAdminInvite(payload) {
  const res = await fetch('/api/admin/invites/redeem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to accept admin invite.');
}
