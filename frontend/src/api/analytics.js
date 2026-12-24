const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchAnalyticsSummary({ token } = {}) {
  const res = await fetch(`${API_BASE}/analytics/summary`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch analytics summary');
  return data;
}

export async function fetchAnalyticsTimeSeries({ metric = 'users', days = 30, token } = {}) {
  const params = new URLSearchParams();
  if (metric) params.append('metric', metric);
  if (days) params.append('days', String(days));

  const res = await fetch(`${API_BASE}/analytics/timeseries?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch analytics time series');
  return data;
}

export async function exportAnalyticsCsv({ dataset = 'summary', days = 30, token } = {}) {
  const params = new URLSearchParams();
  if (dataset) params.append('dataset', dataset);
  if (dataset !== 'summary' && days) params.append('days', String(days));

  const res = await fetch(`${API_BASE}/analytics/export?${params.toString()}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) {
    let message = 'Failed to export analytics CSV';
    try {
      const data = await res.json();
      if (data?.message) message = data.message;
    } catch {
      // ignore JSON parse errors
    }
    throw new Error(message);
  }
  return res.text();
}
