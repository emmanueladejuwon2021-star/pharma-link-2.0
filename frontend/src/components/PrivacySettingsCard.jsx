import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { updateMyProfile } from '../api/profile';

const DEFAULT_PRIVACY = {
  showEmail: false,
  showMatricNumber: false,
  showSocialLinks: true,
  showOnlineStatus: true,
  showReadReceipts: true,
  allowDMs: 'everyone'
};

export default function PrivacySettingsCard({ profile, token, onUpdated }) {
  const [privacy, setPrivacy] = useState({ ...DEFAULT_PRIVACY, ...(profile?.privacy || {}) });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    setPrivacy({ ...DEFAULT_PRIVACY, ...(profile?.privacy || {}) });
  }, [profile?.privacy]);

  const savePrivacy = async (next) => {
    setPrivacy(next);
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await updateMyProfile(token, { privacy: next });
      if (res?.user && onUpdated) onUpdated(res.user);
      setMsg('Privacy settings saved.');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setErr(e.message || 'Could not update privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (key) => savePrivacy({ ...privacy, [key]: !privacy[key] });

  return (
    <section className="card" data-testid="privacy-settings-card" style={{ marginTop: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <Lock size={16} color="var(--primary)" />
        <h3 className="card-title" style={{ margin: 0, fontSize: '0.98rem' }}>Privacy &amp; Messaging</h3>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Choose what other students can see on your profile and in direct messages. Changes save automatically.
      </p>

      {msg && (
        <div className="alert-box success" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <CheckCircle2 size={14} /> <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="alert-box error" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <AlertCircle size={14} /> <span>{err}</span>
        </div>
      )}

      <div className="privacy-grid">
        <label className="privacy-row">
          <span>
            <strong>Show UNILAG email</strong>
            <small>Let peers see your email on your public profile</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showEmail)} disabled={saving} onChange={() => toggle('showEmail')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show matric number</strong>
            <small>Keep hidden for extra privacy by default</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showMatricNumber)} disabled={saving} onChange={() => toggle('showMatricNumber')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show social links</strong>
            <small>Display your X, LinkedIn, and GitHub links</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showSocialLinks)} disabled={saving} onChange={() => toggle('showSocialLinks')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show online status</strong>
            <small>Show green online dot and &ldquo;last seen&rdquo; time</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showOnlineStatus)} disabled={saving} onChange={() => toggle('showOnlineStatus')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Read receipts</strong>
            <small>Let people see blue double-ticks when you read their chat</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showReadReceipts)} disabled={saving} onChange={() => toggle('showReadReceipts')} />
        </label>

        <div className="privacy-row">
          <span>
            <strong>Who can message me</strong>
            <small>Control who can start a new chat with you</small>
          </span>
          <select
            value={privacy.allowDMs || 'everyone'}
            disabled={saving}
            onChange={(e) => savePrivacy({ ...privacy, allowDMs: e.target.value })}
            aria-label="Who can message me"
            style={{ width: 'auto', minWidth: '140px' }}
          >
            <option value="everyone">Everyone</option>
            <option value="followers">People I follow</option>
            <option value="nobody">Nobody</option>
          </select>
        </div>
      </div>
    </section>
  );
}
