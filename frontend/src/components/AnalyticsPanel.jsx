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

export default function AnalyticsPanel({ token }) {
  const [summary, setSummary] = useState(null);
  const [metric, setMetric] = useState('users');
  const [days, setDays] = useState(30);
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  async function loadSummary() {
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
    if (!token) return;
    loadSummary();
  }, [token]);

  useEffect(() => {
    if (!token) return;
    loadSeries(metric, days);
  }, [token, metric, days]);

  async function handleExport(dataset) {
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
    <div data-testid="analytics-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart3 size={20} />
          <h3 style={{ margin: 0 }}>Platform Analytics</h3>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => { loadSummary(); loadSeries(); }}
            disabled={loading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleExport('summary')}
            disabled={exporting || !token}
          >
            <Download size={14} /> Export Summary CSV
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleExport(metric)}
            disabled={exporting || !token}
          >
            <Download size={14} /> Export {metric} CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-box error" style={{ marginBottom: '16px' }}>
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '24px 0' }}>
          <Loader2 size={18} className="spin" /> Loading analytics...
        </div>
      ) : summary ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <div className="card" style={{ padding: '12px' }}>
            <div style={{ fontSize: '12px', opacity: 0.7 }}>Users</div>
            <div style={{ fontSize: '24px', fontWeight: 700 }}>{summary.users?.total ?? 0}</div>
            <div style={{ fontSize: '11px', opacity: 0.7 }}>Suspended: {summary.users?.suspended ?? 0}</div>
          </div>
          <div className="card" style={{ padding: '12px' }}>
            <div style={{ fontSize: '12px', opacity: 0.7 }}>Posts</div>
            <div style={{ fontSize: '24px', fontWeight: 700 }}>{summary.posts?.total ?? 0}</div>
            <div style={{ fontSize: '11px', opacity: 0.7 }}>Views: {summary.posts?.views ?? 0}</div>
          </div>
          <div className="card" style={{ padding: '12px' }}>
            <div style={{ fontSize: '12px', opacity: 0.7 }}>Materials</div>
            <div style={{ fontSize: '24px', fontWeight: 700 }}>{summary.materials?.total ?? 0}</div>
            <div style={{ fontSize: '11px', opacity: 0.7 }}>Downloads: {summary.materials?.downloads ?? 0}</div>
          </div>
          <div className="card" style={{ padding: '12px' }}>
            <div style={{ fontSize: '12px', opacity: 0.7 }}>Engagement</div>
            <div style={{ fontSize: '24px', fontWeight: 700 }}>
              {(summary.engagement?.comments ?? 0) + (summary.engagement?.likes ?? 0)}
            </div>
            <div style={{ fontSize: '11px', opacity: 0.7 }}>
              {summary.engagement?.comments ?? 0} comments · {summary.engagement?.likes ?? 0} likes
            </div>
          </div>
          <div className="card" style={{ padding: '12px' }}>
            <div style={{ fontSize: '12px', opacity: 0.7 }}>Reports</div>
            <div style={{ fontSize: '24px', fontWeight: 700 }}>{summary.reports?.total ?? 0}</div>
            <div style={{ fontSize: '11px', opacity: 0.7 }}>
              Pending: {summary.reports?.byStatus?.pending ?? 0}
            </div>
          </div>
        </div>
      ) : null}

      <div className="card" style={{ padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
          <h4 style={{ margin: 0 }}>Activity Time Series</h4>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              aria-label="Metric"
              style={{
                background: 'var(--input-bg)',
                color: 'var(--text-main)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '13px'
              }}
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              aria-label="Days"
              style={{
                background: 'var(--input-bg)',
                color: 'var(--text-main)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '13px'
              }}
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
        </div>

        {points.length === 0 ? (
          <p style={{ opacity: 0.7, margin: 0 }}>No time-series data available.</p>
        ) : (
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '140px', overflowX: 'auto', paddingBottom: '4px' }}>
            {points.map((p) => {
              const heightPct = Math.round((p.count / maxCount) * 100);
              return (
                <div
                  key={p.date}
                  title={`${p.date}: ${p.count}`}
                  style={{
                    flex: '1 0 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    height: '100%'
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '28px',
                      height: `${Math.max(heightPct, p.count > 0 ? 8 : 2)}%`,
                      background: 'var(--primary, #0f766e)',
                      borderRadius: '4px 4px 0 0',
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
