import React, { useEffect, useState } from 'react';
import { Award, Eye, EyeOff, Plus, Trash2, X, Shield } from 'lucide-react';
import {
  fetchAdminSettings,
  saveAdminSettings,
  fetchAdminPointsOverview,
  adjustUserPointsAdmin,
  awardBadgeAdmin,
  toggleLeaderboardVisibilityAdmin,
  fetchReportContextAdmin
} from '../../api/adminSystems';
import { fetchFaqs, createFaq, deleteFaq, fetchFeedback, updateFeedback } from '../../api/support';
import { SkeletonList, EmptyState } from '../ui/StatePrimitives';

export function AdminSettingsPanel({ token, onFeedback }) {
  const [settings, setSettings] = useState(null);
  const [bannedWordsText, setBannedWordsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchAdminSettings(token)
      .then((res) => {
        setSettings(res.settings);
        setBannedWordsText((res.settings?.bannedWords || []).join(', '));
      })
      .catch((err) => onFeedback?.('error', err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        ...settings,
        bannedWords: bannedWordsText.split(',').map((w) => w.trim()).filter(Boolean)
      };
      const res = await saveAdminSettings(token, payload);
      setSettings(res.settings);
      onFeedback?.('success', 'System settings & auto-mod rules saved.');
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) return <SkeletonList count={3} lines={2} />;

  const toggleRolePerm = (role, perm) => {
    setSettings((prev) => ({
      ...prev,
      rolePermissions: {
        ...(prev.rolePermissions || {}),
        [role]: {
          ...(prev.rolePermissions?.[role] || {}),
          [perm]: !prev.rolePermissions?.[role]?.[perm]
        }
      }
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} data-testid="admin-settings-panel">
      <section className="card" style={{ margin: 0 }}>
        <h3 className="card-title" style={{ marginBottom: '8px' }}>Maintenance &amp; Emergency Freezes</h3>
        <div className="privacy-grid">
          <label className="privacy-row">
            <span><strong>Maintenance Mode</strong><small>Show site-wide notice banner</small></span>
            <input type="checkbox" checked={Boolean(settings.maintenanceMode)} onChange={() => setSettings({ ...settings, maintenanceMode: !settings.maintenanceMode })} />
          </label>
          <label className="privacy-row">
            <span><strong>Posting Freeze</strong><small>Pause new student posts &amp; comments</small></span>
            <input type="checkbox" checked={Boolean(settings.postingFreeze)} onChange={() => setSettings({ ...settings, postingFreeze: !settings.postingFreeze })} />
          </label>
          <label className="privacy-row">
            <span><strong>Vault Uploads Freeze</strong><small>Pause new Vault file uploads</small></span>
            <input type="checkbox" checked={Boolean(settings.uploadsFreeze)} onChange={() => setSettings({ ...settings, uploadsFreeze: !settings.uploadsFreeze })} />
          </label>
          <label className="privacy-row">
            <span><strong>Signups Freeze</strong><small>Pause new account registrations</small></span>
            <input type="checkbox" checked={Boolean(settings.signupsFreeze)} onChange={() => setSettings({ ...settings, signupsFreeze: !settings.signupsFreeze })} />
          </label>
        </div>
        <textarea
          rows="2"
          className="ui-select"
          style={{ width: '100%', marginTop: '10px' }}
          placeholder="Maintenance message shown to students..."
          value={settings.maintenanceMessage || ''}
          onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
        />
      </section>

      <section className="card" style={{ margin: 0 }}>
        <h3 className="card-title" style={{ marginBottom: '8px' }}>Auto-Mod &amp; Spam Filter</h3>
        <div className="privacy-grid">
          <label className="privacy-row">
            <span><strong>Enable Auto-Mod</strong><small>Auto-flag posts/comments matching rules</small></span>
            <input type="checkbox" checked={Boolean(settings.automodEnabled)} onChange={() => setSettings({ ...settings, automodEnabled: !settings.automodEnabled })} />
          </label>
          <label className="privacy-row">
            <span><strong>Block Spam Links</strong><small>Flag Telegram/WhatsApp invite &amp; shortener links</small></span>
            <input type="checkbox" checked={Boolean(settings.blockSpamLinks)} onChange={() => setSettings({ ...settings, blockSpamLinks: !settings.blockSpamLinks })} />
          </label>
        </div>
        <label style={{ display: 'block', marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
          Restricted keywords (comma-separated)
        </label>
        <textarea
          rows="2"
          className="ui-select"
          style={{ width: '100%', marginTop: '4px' }}
          placeholder="e.g. scam, betting, giveaway"
          value={bannedWordsText}
          onChange={(e) => setBannedWordsText(e.target.value)}
        />
      </section>

      <section className="card" style={{ margin: 0 }}>
        <h3 className="card-title" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Shield size={16} color="var(--primary)" /> Role Permissions Matrix
        </h3>
        {['moderator', 'pans_exec', 'level_rep'].map((role) => (
          <div key={role} style={{ marginBottom: '10px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '12.5px', textTransform: 'uppercase', color: 'var(--primary)' }}>{role.replace('_', ' ')}</strong>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '6px' }}>
              {Object.keys(settings.rolePermissions?.[role] || {}).map((perm) => (
                <label key={perm} style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={Boolean(settings.rolePermissions[role][perm])} onChange={() => toggleRolePerm(role, perm)} />
                  {perm}
                </label>
              ))}
            </div>
          </div>
        ))}
      </section>

      <div>
        <button type="button" className="btn-primary" disabled={saving} onClick={handleSave}>
          {saving ? 'Saving...' : 'Save All System Settings'}
        </button>
      </div>
    </div>
  );
}

export function AdminPointsPanel({ token, onFeedback }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deltaByUser, setDeltaByUser] = useState({});
  const [badgeByUser, setBadgeByUser] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminPointsOverview(token);
      setLeaderboard(res.leaderboard || []);
      setBadges(res.availableBadges || []);
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  if (loading) return <SkeletonList count={3} lines={1} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid="admin-points-panel">
      {leaderboard.length === 0 ? (
        <EmptyState title="No point records yet" description="Student points will appear here." />
      ) : (
        <div className="admin-list">
          {leaderboard.map((u) => (
            <div key={u.userId} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{u.fullName}</strong> {u.hideFromLeaderboard && <small style={{ color: 'var(--accent)' }}>(Hidden)</small>}
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {u.level} · {u.department || 'Pharmacy'} · <strong>{u.points} pts</strong>
                </div>
              </div>
              <div className="admin-row-actions" style={{ flexWrap: 'wrap' }}>
                <input
                  type="number"
                  placeholder="+/- pts"
                  className="ui-select"
                  style={{ width: '82px' }}
                  value={deltaByUser[u.userId] ?? ''}
                  onChange={(e) => setDeltaByUser((p) => ({ ...p, [u.userId]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={async () => {
                    try {
                      const res = await adjustUserPointsAdmin(token, { userId: u.userId, points: deltaByUser[u.userId], reason: 'Admin moderation' });
                      onFeedback?.('success', res.message);
                      load();
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    }
                  }}
                >
                  Apply
                </button>
                <select
                  className="ui-select"
                  value={badgeByUser[u.userId] || ''}
                  onChange={(e) => setBadgeByUser((p) => ({ ...p, [u.userId]: e.target.value }))}
                >
                  <option value="">Badge...</option>
                  {badges.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
                </select>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={!badgeByUser[u.userId]}
                  onClick={async () => {
                    try {
                      await awardBadgeAdmin(token, { userId: u.userId, badgeKey: badgeByUser[u.userId] });
                      onFeedback?.('success', 'Badge awarded.');
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    }
                  }}
                >
                  <Award size={12} /> Award
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  title="Toggle leaderboard visibility"
                  onClick={async () => {
                    try {
                      const res = await toggleLeaderboardVisibilityAdmin(token, u.userId);
                      setLeaderboard((prev) => prev.map((x) => (x.userId === u.userId ? { ...x, hideFromLeaderboard: res.hideFromLeaderboard } : x)));
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    }
                  }}
                >
                  {u.hideFromLeaderboard ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminFaqFeedbackPanel({ token, onFeedback }) {
  const [subTab, setSubTab] = useState('faqs');
  const [faqs, setFaqs] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newFaq, setNewFaq] = useState({ question: '', answer: '', category: 'General' });

  const load = async () => {
    setLoading(true);
    try {
      const [faqRes, fbRes] = await Promise.all([
        fetchFaqs({ all: true, token }),
        fetchFeedback({ token })
      ]);
      setFaqs(faqRes.faqs || []);
      setFeedback(fbRes.feedback || []);
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  if (loading) return <SkeletonList count={3} lines={2} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="admin-faq-feedback-panel">
      <div className="segmented-tabs">
        <button type="button" className={`segmented-tab-btn ${subTab === 'faqs' ? 'active' : ''}`} onClick={() => setSubTab('faqs')}>
          FAQs ({faqs.length})
        </button>
        <button type="button" className={`segmented-tab-btn ${subTab === 'feedback' ? 'active' : ''}`} onClick={() => setSubTab('feedback')}>
          Feedback ({feedback.length})
        </button>
      </div>

      {subTab === 'faqs' ? (
        <>
          <form
            className="card"
            style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await createFaq(newFaq, { token });
                setNewFaq({ question: '', answer: '', category: 'General' });
                onFeedback?.('success', 'FAQ added.');
                load();
              } catch (err) {
                onFeedback?.('error', err.message);
              }
            }}
          >
            <input className="ui-select" required placeholder="Question" value={newFaq.question} onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })} />
            <textarea className="ui-select" required rows="2" placeholder="Answer" value={newFaq.answer} onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })} />
            <div style={{ display: 'flex', gap: '8px' }}>
              <input className="ui-select" placeholder="Category" value={newFaq.category} onChange={(e) => setNewFaq({ ...newFaq, category: e.target.value })} />
              <button type="submit" className="btn-primary btn-sm"><Plus size={13} /> Add FAQ</button>
            </div>
          </form>
          <div className="admin-list">
            {faqs.map((f) => (
              <div key={f._id} className="admin-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{f.question}</strong>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{f.answer}</div>
                </div>
                <button
                  type="button"
                  className="btn-danger-ghost"
                  onClick={async () => {
                    await deleteFaq(f._id, { token });
                    setFaqs((prev) => prev.filter((x) => x._id !== f._id));
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </>
      ) : feedback.length === 0 ? (
        <EmptyState title="No feedback yet" description="Student feature ideas and bug reports appear here." />
      ) : (
        <div className="admin-list">
          {feedback.map((fb) => (
            <div key={fb._id} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{fb.type || 'feedback'} · {fb.status || 'new'}</strong>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{fb.message}</div>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={async () => {
                  await updateFeedback(fb._id, { status: 'reviewed' }, { token });
                  setFeedback((prev) => prev.map((x) => (x._id === fb._id ? { ...x, status: 'reviewed' } : x)));
                }}
              >
                Mark Reviewed
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminReportContextModal({ reportId, token, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!reportId) return;
    setLoading(true);
    fetchReportContextAdmin(token, reportId)
      .then(setData)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [reportId, token]);

  if (!reportId) return null;

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-container" style={{ maxWidth: '560px' }}>
        <div className="modal-header">
          <div className="modal-title">Report Dispute Context</div>
          <button type="button" className="btn-icon-close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          {loading ? (
            <SkeletonList count={2} lines={2} />
          ) : err ? (
            <p style={{ color: 'var(--danger)' }}>{err}</p>
          ) : data?.messages?.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.messages.map((m) => (
                <div
                  key={m._id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${String(m._id) === String(data.targetMessageId) ? 'var(--danger)' : 'var(--border)'}`,
                    background: String(m._id) === String(data.targetMessageId) ? 'var(--error-bg)' : 'var(--surface-muted)',
                    fontSize: '12.5px'
                  }}
                >
                  {m.text || m.caption || '[Attachment]'}
                </div>
              ))}
            </div>
          ) : data?.post ? (
            <div>
              <strong>{data.post.title || 'Post'}</strong>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{data.post.content}</p>
            </div>
          ) : (
            <EmptyState title="No extra context" description="The reported item may already have been deleted." />
          )}
        </div>
      </div>
    </div>
  );
}
