import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, Send, LogOut, ArrowUpCircle } from 'lucide-react';
import {
  warnOrMuteUser,
  unmuteUserAdmin,
  notifyUserAdmin,
  revokeUserSessionsAdmin,
  editUserProfileAdmin,
  promoteCohortLevelsAdmin
} from '../../api/adminSystems';

export function AdminUserActionsModal({ user, token, isAdmin, onClose, onUpdated, onFeedback }) {
  const [tab, setTab] = useState('warn');
  const [busy, setBusy] = useState(false);

  // Warn / Mute state
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState('warning');
  const [muteHours, setMuteHours] = useState(0);

  // Direct notice state
  const [notice, setNotice] = useState('');

  // Edit profile state
  const [editForm, setEditForm] = useState({
    fullName: user?.fullName || '',
    matricNumber: user?.matricNumber || '',
    level: user?.level || '200L',
    department: user?.department || '',
    verificationStatus: user?.verificationStatus || 'unverified'
  });

  useEffect(() => {
    if (!user) return;
    setEditForm({
      fullName: user.fullName || '',
      matricNumber: user.matricNumber || '',
      level: user.level || '200L',
      department: user.department || '',
      verificationStatus: user.verificationStatus || 'unverified'
    });
  }, [user]);

  if (!user) return null;

  const isMuted = user.mutedUntil && new Date(user.mutedUntil).getTime() > Date.now();

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-container" style={{ maxWidth: '520px' }} data-testid="admin-user-actions-modal">
        <div className="modal-header">
          <div className="modal-title">
            <ShieldAlert size={16} color="var(--primary)" />
            <span>Manage {user.fullName}</span>
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="segmented-tabs">
            <button type="button" className={`segmented-tab-btn ${tab === 'warn' ? 'active' : ''}`} onClick={() => setTab('warn')}>Warn / Mute</button>
            <button type="button" className={`segmented-tab-btn ${tab === 'notify' ? 'active' : ''}`} onClick={() => setTab('notify')}>Notice</button>
            {isAdmin && (
              <button type="button" className={`segmented-tab-btn ${tab === 'edit' ? 'active' : ''}`} onClick={() => setTab('edit')}>Edit Info</button>
            )}
          </div>

          {tab === 'warn' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Current strikes: <strong>{user.warningsCount || 0}</strong>
                {isMuted && <span style={{ color: 'var(--danger)', marginLeft: '8px' }}>Muted until {new Date(user.mutedUntil).toLocaleString()}</span>}
              </div>
              <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="ui-select">
                <option value="notice">Notice</option>
                <option value="warning">Official Warning</option>
                <option value="strike">Strike</option>
              </select>
              <select value={muteHours} onChange={(e) => setMuteHours(Number(e.target.value))} className="ui-select">
                <option value={0}>No mute (warning only)</option>
                <option value={24}>Mute posting/comments for 24 hours</option>
                <option value={72}>Mute posting/comments for 3 days</option>
                <option value={168}>Mute posting/comments for 7 days</option>
              </select>
              <textarea
                rows="3"
                placeholder="Reason for warning or temporary mute..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="ui-select"
                style={{ width: '100%' }}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={busy || !reason.trim()}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await warnOrMuteUser(token, user._id, { reason, severity, muteHours });
                      onFeedback?.('success', res.message);
                      onUpdated?.();
                      onClose();
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Issue {muteHours > 0 ? 'Mute & Warning' : 'Warning'}
                </button>
                {isMuted && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await unmuteUserAdmin(token, user._id);
                        onFeedback?.('success', 'User unmuted.');
                        onUpdated?.();
                        onClose();
                      } catch (err) {
                        onFeedback?.('error', err.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Unmute Now
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'notify' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <textarea
                rows="3"
                placeholder="Send a direct official notice to this student..."
                value={notice}
                onChange={(e) => setNotice(e.target.value)}
                className="ui-select"
                style={{ width: '100%' }}
              />
              <button
                type="button"
                className="btn-primary btn-sm"
                disabled={busy || !notice.trim()}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await notifyUserAdmin(token, user._id, notice);
                    onFeedback?.('success', res.message);
                    setNotice('');
                    onClose();
                  } catch (err) {
                    onFeedback?.('error', err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Send size={13} /> Send Official Notice
              </button>
            </div>
          )}

          {tab === 'edit' && isAdmin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input className="ui-select" placeholder="Full Name" value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} />
              <input className="ui-select" placeholder="Matric Number" value={editForm.matricNumber} onChange={(e) => setEditForm({ ...editForm, matricNumber: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <select className="ui-select" value={editForm.level} onChange={(e) => setEditForm({ ...editForm, level: e.target.value })}>
                  {['200L', '300L', '400L', '500L', 'Graduate'].map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <select className="ui-select" value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}>
                  <option value="">No dept</option>
                  {['PCH', 'PHC', 'PCG', 'CPH', 'PMI', 'PCT', 'PCL'].map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <select className="ui-select" value={editForm.verificationStatus} onChange={(e) => setEditForm({ ...editForm, verificationStatus: e.target.value })}>
                {['unverified', 'pending', 'verified', 'rejected'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button
                type="button"
                className="btn-primary btn-sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await editUserProfileAdmin(token, user._id, editForm);
                    onFeedback?.('success', 'User profile updated.');
                    onUpdated?.();
                    onClose();
                  } catch (err) {
                    onFeedback?.('error', err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Save Details
              </button>
            </div>
          )}

          {isAdmin && (
            <div style={{ marginTop: '6px', paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Security: invalidate all active login tokens</span>
              <button
                type="button"
                className="btn-danger-ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await revokeUserSessionsAdmin(token, user._id);
                    onFeedback?.('success', res.message);
                  } catch (err) {
                    onFeedback?.('error', err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <LogOut size={12} /> Force Sign-Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminBulkPromoteCard({ token, onFeedback, onPromoted }) {
  const [preview, setPreview] = useState(null);
  const [includeGraduates, setIncludeGraduates] = useState(false);
  const [busy, setBusy] = useState(false);

  const runPreview = async () => {
    setBusy(true);
    try {
      const res = await promoteCohortLevelsAdmin(token, { previewOnly: true, includeGraduates });
      setPreview(res.preview);
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const applyPromotion = async () => {
    setBusy(true);
    try {
      const res = await promoteCohortLevelsAdmin(token, { previewOnly: false, includeGraduates });
      onFeedback?.('success', res.message);
      setPreview(null);
      onPromoted?.();
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '12px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', background: 'var(--surface-muted)', marginBottom: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <strong style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ArrowUpCircle size={14} color="var(--primary)" /> Bulk Annual Level Promotion
          </strong>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            Promote verified cohorts up one level for a new academic session.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <input type="checkbox" checked={includeGraduates} onChange={(e) => setIncludeGraduates(e.target.checked)} />
            Graduate 500L
          </label>
          <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={runPreview}>
            Preview Counts
          </button>
        </div>
      </div>
      {preview && (
        <div style={{ marginTop: '10px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '12px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {Object.entries(preview).map(([k, v]) => (
              <span key={k}><strong>{k}:</strong> {v}</span>
            ))}
          </div>
          <button type="button" className="btn-danger" disabled={busy} onClick={applyPromotion}>
            Confirm Promotion
          </button>
        </div>
      )}
    </div>
  );
}
