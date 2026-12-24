import { parseJsonResponse } from './http';

const API_BASE = '/api';

export async function fetchMaterials(token, filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '' && val !== 'all') {
      params.append(key, String(val));
    }
  });

  const queryStr = params.toString();
  const url = `${API_BASE}/materials${queryStr ? `?${queryStr}` : ''}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch materials');
}

export async function fetchMaterialById(token, id) {
  const res = await fetch(`${API_BASE}/materials/${id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch material');
}

export async function uploadMaterial(token, payload) {
  const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
  const headers = { Authorization: `Bearer ${token}` };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}/materials`, {
    method: 'POST',
    headers,
    body: isFormData ? payload : JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to upload material');
}

export async function downloadMaterial(token, id) {
  const res = await fetch(`${API_BASE}/materials/${id}/download`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to download material');
}

export async function updateMaterial(token, id, data) {
  const res = await fetch(`${API_BASE}/materials/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(data)
  });
  return parseJsonResponse(res, 'Failed to update material');
}

export async function deleteMaterial(token, id) {
  const res = await fetch(`${API_BASE}/materials/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to delete material');
}
