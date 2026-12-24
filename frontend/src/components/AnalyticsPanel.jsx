import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Loader2, RefreshCw } from 'lucide-react';
import {
  fetchAnalyticsSummary,
  fetchAnalyticsTimeSeries,
  exportAnalyticsCsv
} from '../api/analytics';

const METRICS = [
  'users',
  'posts',
  'materials',
  'comments',
  'likes',
  'relinks',
  'bookmarks',
  'reports',
  'verifications'
];

const DEMO_SUMMARY = {
  users: { total: 0, suspended: 0 },
  posts: { total: 0, views: 0 },
  materials: { total: 0, downloads: 0 },
  engagement: { comments: 0, likes: 0 },
  reports: { total: 0, byStatus: { pending: 0 } }
};

export default function AnalyticsPanel({ token, embedded = false }) {
  const isDemo = !token || token.startsWith('demo-');
  const [summary, setSummary] = useState(isDemo ? DEMO_SUMMARY : null);
  const [metric, setMetric] = useState('users');
  const [days, setDays] = useState(30);
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  async function loadSummary() {
    if (isDemo) {
      setSummary(DEMO_SUMMARY);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchAnalyticsSummary({ token });
      setSummary(data.summary);
    } catch (err) {
      setError(err.message || 'Failed to load analytics summary.');
    } finally {
      setLoading(false);
    }
  }

  async function loadSeries(selectedMetric = metric, selectedDays = days) {
    if (isDemo) {
      setPoints([]);
      return;
    }
    try {
      const data = await fetchAnalyticsTimeSeries({
        metric: selectedMetric,
        days: selectedDays,
        token
      });
      setPoints(data.points || []);
    } catch (err) {
      setError(err.message || 'Failed to load time series.');
    }
  }

  useEffect(() => {
    loadSummary();
  }, [token]);

  useEffect(() => {
    loadSeries(metric, days);
  }, [token, metric, days]);

  async function handleExport(dataset) {
    if (isDemo) return;
    setExporting(true);
    setError('');
    try {
      const csvText = await exportAnalyticsCsv({ dataset, days, token });
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pharmalink-${dataset}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  }

  const maxCount = Math.max(1, ...points.map((p) => p.count));

  return (
    <div className={embedded ? '' : 'admin-workspace'} data-testid="analytics-panel">
      <div className="admin-section-head">
        <div className="admin-section-title-group">
          <h3 className="admin-section-title">
            <BarChart3 size={17} color="var(--primary)" />
            Platform Analytics
          </h3>
        </div>
        <div className="admin-section-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => {
              loadSummary();
              loadSeries();
            }}
            disabled={loading || isDemo}
          >
            <RefreshCw size={13} /> Refresh
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => handleExport('summary')}
            disabled={exporting || isDemo}
          >
            <Download size={13} /> Summary CSV
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => handleExport(metric)}
            disabled={exporting || isDemo}
          >
            <Download size={13} /> Export {metric}
          </button>
        </div>
      </div>

      {isDemo && (
        <div className="admin-demo-note" data-testid="analytics-demo-note">
          Demo preview mode: sign in with a live administrator account to view real-time trends and export CSV reports.
        </div>
      )}

      {error && (
        <div className="alert-box error" style={{ marginBottom: '12px' }}>
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="admin-loading">
          <Loader2 size={18} className="admin-spin" />
          <span>Loading analytics...</span>
        </div>
      ) : summary ? (
        <div className="admin-analytics-grid">
          <div className="admin-stat-tile">
            <span className="admin-stat-label">Users</span>
            <span className="admin-stat-value">{summary.users?.total ?? 0}</span>
            <span className="admin-stat-sub">Suspended: {summary.users?.suspended ?? 0}</span>
          </div>
          <div className="admin-stat-tile">
            <span className="admin-stat-label">Posts</span>
            <span className="admin-stat-value">{summary.posts?.total ?? 0}</span>
            <span className="admin-stat-sub">Views: {summary.posts?.views ?? 0}</span>
          </div>
          <div className="admin-stat-tile">
            <span className="admin-stat-label">Materials</span>
            <span className="admin-stat-value">{summary.materials?.total ?? 0}</span>
            <span className="admin-stat-sub">Downloads: {summary.materials?.downloads ?? 0}</span>
          </div>
          <div className="admin-stat-tile">
            <span className="admin-stat-label">Engagement</span>
            <span className="admin-stat-value">
              {(summary.engagement?.comments ?? 0) + (summary.engagement?.likes ?? 0)}
            </span>
            <span className="admin-stat-sub">
              {summary.engagement?.comments ?? 0} comments &middot; {summary.engagement?.likes ?? 0} likes
            </span>
          </div>
          <div className="admin-stat-tile">
            <span className="admin-stat-label">Reports</span>
            <span className="admin-stat-value">{summary.reports?.total ?? 0}</span>
            <span className="admin-stat-sub">
              Pending: {summary.reports?.byStatus?.pending ?? 0}
            </span>
          </div>
        </div>
      ) : null}

      <div className="admin-chart-panel">
        <div className="admin-chart-head">
          <h4 className="admin-chart-title">Activity Time Series</h4>
          <div className="admin-section-actions">
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              aria-label="Metric"
              className="admin-select"
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              aria-label="Days"
              className="admin-select"
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
        </div>

        {points.length === 0 ? (
          <p className="admin-row-meta" style={{ margin: 0 }}>
            No time-series data available yet.
          </p>
        ) : (
          <div className="admin-chart-bars">
            {points.map((p) => {
              const heightPct = Math.round((p.count / maxCount) * 100);
              return (
                <div
                  key={p.date}
                  title={`${p.date}: ${p.count}`}
                  className="admin-chart-col"
                >
                  <div
                    className="admin-chart-bar"
                    style={{
                      height: `${Math.max(heightPct, p.count > 0 ? 8 : 2)}%`,
                      opacity: p.count > 0 ? 1 : 0.25
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
