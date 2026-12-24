const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchAdminMetrics({ token } = {}) {
  const res = await fetch(`${API_BASE}/admin/metrics`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch admin metrics');
  return data;
}

export async function fetchVerificationQueue({ status = 'pending', level, token } = {}) {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (level) params.append('level', level);

  const res = await fetch(`${API_BASE}/admin/verifications?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch verification queue');
  return data;
}

export async function approveVerification(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/admin/verifications/${id}/approve`, {
    method: 'POST',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to approve verification');
  return data;
}

export async function rejectVerification(id, reason, { token } = {}) {
  const res = await fetch(`${API_BASE}/admin/verifications/${id}/reject`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ reason })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to reject verification');
  return data;
}

export async function bulkVerifications(ids, action, reason = '', { token } = {}) {
  const res = await fetch(`${API_BASE}/admin/verifications/bulk`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ ids, action, reason })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Bulk verification action failed');
  return data;
}

export async function fetchPlatformUsers({ role, level, department, verificationStatus, isSuspended, search, page, limit, token } = {}) {
  const params = new URLSearchParams();
  if (role && role !== 'all') params.append('role', role);
  if (level && level !== 'all') params.append('level', level);
  if (department && department !== 'all') params.append('department', department);
  if (verificationStatus && verificationStatus !== 'all') params.append('verificationStatus', verificationStatus);
  if (isSuspended === 'true' || isSuspended === 'false') params.append('isSuspended', isSuspended);
  if (search) params.append('search', search);
  if (page) params.append('page', page);
  if (limit) params.append('limit', limit);

  const res = await fetch(`${API_BASE}/admin/users?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch users');
  return data;
}

export async function updateUserRole(id, role, { token } = {}) {
  const res = await fetch(`${API_BASE}/admin/users/${id}/role`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ role })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update user role');
  return data;
}

export async function toggleUserSuspension(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/admin/users/${id}/suspend`, {
    method: 'PATCH',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to toggle suspension');
  return data;
}

export async function fetchAuditLogs({ action, page = 1, limit = 25, token } = {}) {
  const params = new URLSearchParams();
  if (action && action !== 'all') params.append('action', action);
  params.append('page', String(page));
  params.append('limit', String(limit));

  const res = await fetch(`${API_BASE}/admin/audit-logs?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch audit logs');
  return data;
}

export async function sendAdminBroadcast({ message, level = 'All Levels', department = 'all', token } = {}) {
  const res = await fetch(`${API_BASE}/admin/broadcast`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ message, level, department })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to send broadcast');
  return data;
}
