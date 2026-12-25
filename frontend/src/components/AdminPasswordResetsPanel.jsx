import React, { useEffect, useState, useCallback } from 'react';
import { KeyRound, RefreshCw, Ban, Loader2 } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function AdminPasswordResetsPanel({ token }) {
  const [resets, setResets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadResets = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/password-resets', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await parseJsonResponse(res, 'Could not load password reset history.');
      setResets(data.resets || []);
    } catch (err) {
      setError(err.message || 'Could not load password reset history.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadResets();
  }, [loadResets]);

  const handleRevoke = async (id) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/admin/password-resets/${id}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      await parseJsonResponse(res, 'Could not revoke reset link.');
      setResets((prev) =>
        prev.map((r) => (r._id === id ? { ...r, status: 'revoked', revokedAt: new Date().toISOString() } : r))
      );
    } catch (err) {
      setError(err.message || 'Could not revoke reset link.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-card" style={{ marginTop: '14px' }} data-testid="admin-password-resets-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
        <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.94rem' }}>
          <KeyRound size={15} color="var(--primary)" /> Recent Password Reset Links
        </h4>
        <button type="button" className="btn-secondary btn-sm" onClick={loadResets} disabled={loading}>
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {error && <div className="alert-box error" style={{ marginBottom: '8px', fontSize: '0.8rem' }}>{error}</div>}

      {loading ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Loader2 size={14} className="admin-spin" /> Loading reset history...
        </div>
      ) : resets.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          No password reset links have been generated yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {resets.map((r) => (
            <div
              key={r._id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '8px 10px',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                fontSize: '0.82rem'
              }}
            >
              <div>
                <strong>{r.userName}</strong>{' '}
                {r.userEmail && <span style={{ color: 'var(--text-muted)' }}>({r.userEmail})</span>}
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  Created {new Date(r.createdAt).toLocaleString()} · Expires {new Date(r.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className={`admin-pill ${r.status === 'active' ? 'info' : r.status === 'used' ? 'success' : ''}`} style={{ textTransform: 'capitalize' }}>
                  {r.status}
                </span>
                {r.status === 'active' && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={busyId === r._id}
                    onClick={() => handleRevoke(r._id)}
                    style={{ color: '#dc2626' }}
                  >
                    <Ban size={12} /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
