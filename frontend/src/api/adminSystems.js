const API_BASE = '/api/admin';

function headers(token) {
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

async function reqJson(url, options, fallbackMsg) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || fallbackMsg);
  return data;
}

// Content Moderation
export const fetchAdminPosts = (token, search = '') =>
  reqJson(`${API_BASE}/content/posts?search=${encodeURIComponent(search)}`, { headers: headers(token) }, 'Failed to load posts');

export const deleteAdminPost = (token, id, reason) =>
  reqJson(`${API_BASE}/content/posts/${id}`, { method: 'DELETE', headers: headers(token), body: JSON.stringify({ reason }) }, 'Failed to delete post');

export const fetchAdminComments = (token, search = '') =>
  reqJson(`${API_BASE}/content/comments?search=${encodeURIComponent(search)}`, { headers: headers(token) }, 'Failed to load comments');

export const deleteAdminComment = (token, id) =>
  reqJson(`${API_BASE}/content/comments/${id}`, { method: 'DELETE', headers: headers(token) }, 'Failed to delete comment');

// Vault Moderation
export const fetchAdminMaterials = (token, search = '', unverifiedOfficial = false) =>
  reqJson(`${API_BASE}/content/materials?search=${encodeURIComponent(search)}&unverifiedOfficial=${unverifiedOfficial}`, { headers: headers(token) }, 'Failed to load materials');

export const toggleVerifyAdminMaterial = (token, id) =>
  reqJson(`${API_BASE}/content/materials/${id}/verify`, { method: 'POST', headers: headers(token) }, 'Failed to verify material');

export const deleteAdminMaterial = (token, id) =>
  reqJson(`${API_BASE}/content/materials/${id}`, { method: 'DELETE', headers: headers(token) }, 'Failed to delete material');

// Trash / Restore
export const fetchAdminTrash = (token) =>
  reqJson(`${API_BASE}/trash`, { headers: headers(token) }, 'Failed to load trash');

export const restoreAdminTrashItem = (token, type, id) =>
  reqJson(`${API_BASE}/trash/${type}/${id}/restore`, { method: 'POST', headers: headers(token) }, 'Failed to restore item');

// User Controls
export const warnOrMuteUser = (token, id, payload) =>
  reqJson(`${API_BASE}/users/${id}/warn`, { method: 'POST', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to issue warning');

export const unmuteUserAdmin = (token, id) =>
  reqJson(`${API_BASE}/users/${id}/unmute`, { method: 'POST', headers: headers(token) }, 'Failed to unmute user');

export const notifyUserAdmin = (token, id, message) =>
  reqJson(`${API_BASE}/users/${id}/notify`, { method: 'POST', headers: headers(token), body: JSON.stringify({ message }) }, 'Failed to notify user');

export const revokeUserSessionsAdmin = (token, id) =>
  reqJson(`${API_BASE}/users/${id}/revoke-sessions`, { method: 'POST', headers: headers(token) }, 'Failed to revoke sessions');

export const editUserProfileAdmin = (token, id, payload) =>
  reqJson(`${API_BASE}/users/${id}/profile`, { method: 'PATCH', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to edit user');

export const promoteCohortLevelsAdmin = (token, payload) =>
  reqJson(`${API_BASE}/users/promote-levels`, { method: 'POST', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to promote levels');

// System Settings (Maintenance, Freezes, Auto-Mod, Role Permissions)
export const fetchAdminSettings = (token) =>
  reqJson(`${API_BASE}/settings`, { headers: headers(token) }, 'Failed to load settings');

export const saveAdminSettings = (token, payload) =>
  reqJson(`${API_BASE}/settings`, { method: 'PATCH', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to save settings');

// Points & Leaderboard Moderation
export const fetchAdminPointsOverview = (token) =>
  reqJson(`${API_BASE}/points/overview`, { headers: headers(token) }, 'Failed to load points overview');

export const adjustUserPointsAdmin = (token, payload) =>
  reqJson(`${API_BASE}/points/adjust`, { method: 'POST', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to adjust points');

export const awardBadgeAdmin = (token, payload) =>
  reqJson(`${API_BASE}/points/badge`, { method: 'POST', headers: headers(token), body: JSON.stringify(payload) }, 'Failed to award badge');

export const toggleLeaderboardVisibilityAdmin = (token, id) =>
  reqJson(`${API_BASE}/users/${id}/leaderboard-visibility`, { method: 'PATCH', headers: headers(token) }, 'Failed to update visibility');

// Report Context Viewer
export const fetchReportContextAdmin = (token, reportId) =>
  reqJson(`${API_BASE}/reports/${reportId}/context`, { headers: headers(token) }, 'Failed to load report context');

// Audit Logs CSV Export
export async function downloadAuditLogsCsv(token, action = 'all') {
  const res = await fetch(`${API_BASE}/audit-logs/export?action=${encodeURIComponent(action)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) throw new Error('Failed to export audit logs');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bdpharm-audit-logs.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
