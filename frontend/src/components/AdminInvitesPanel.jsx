import React, { useEffect, useRef, useState } from 'react';
import {
  Link2,
  Copy,
  Check,
  MessageCircle,
  Ban,
  Loader2,
  AlertCircle,
  Plus
} from 'lucide-react';
import {
  createAdminInvite,
  fetchAdminInvites,
  revokeAdminInvite
} from '../api/adminInvites';

const EXPIRY_OPTIONS = [
  { value: 1, label: '1 hour' },
  { value: 12, label: '12 hours' },
  { value: 24, label: '24 hours' },
  { value: 48, label: '48 hours' },
  { value: 168, label: '7 days' }
];

function statusBadgeClass(status) {
  if (status === 'active') return 'admin-pill success';
  if (status === 'used') return 'admin-pill info';
  if (status === 'revoked') return 'admin-pill danger';
  return 'admin-pill warn';
}

export default function AdminInvitesPanel({ token, isPreview = false }) {
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [role, setRole] = useState('moderator');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [label, setLabel] = useState('');
  const [latestLink, setLatestLink] = useState(null); // { url, role, label, expiresAt }
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const submitLockRef = useRef(false);

  async function loadInvites() {
    if (isPreview || !token) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminInvites({ token });
      setInvites(data.invites || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin invites.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInvites();
  }, [token, isPreview]);

  async function handleCreate(e) {
    e.preventDefault();
    if (isPreview || !token || submitLockRef.current) return;
    submitLockRef.current = true;
    setCreating(true);
    setError('');
    setSuccessMsg('');
    setCopied(false);
    try {
      const data = await createAdminInvite({ role, expiresInHours, label }, { token });
      setLatestLink({
        url: data.inviteUrl,
        role: data.invite?.role || role,
        label: data.invite?.label || label,
        expiresAt: data.invite?.expiresAt
      });
      setLabel('');
      setSuccessMsg('One-time invite link generated! Send it securely — it works only once.');
      setInvites((prev) => [data.invite, ...prev]);
    } catch (err) {
      setError(err.message || 'Failed to generate invite link.');
    } finally {
      setCreating(false);
      submitLockRef.current = false;
    }
  }

  async function handleRevoke(id) {
    if (isPreview || !token) return;
    setError('');
    try {
      const data = await revokeAdminInvite(id, { token });
      setInvites((prev) => prev.map((inv) => (inv._id === id ? data.invite : inv)));
      setSuccessMsg('Invite link revoked.');
    } catch (err) {
      setError(err.message || 'Failed to revoke invite link.');
    }
  }

  async function handleCopy(url) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Copy blocked by browser — select the link manually and copy it.');
    }
  }

  const whatsappUrl = latestLink
    ? `https://wa.me/?text=${encodeURIComponent(
        `Hi${latestLink.label ? ` (${latestLink.label})` : ''}, you've been invited to join BD-Pharm as ${latestLink.role.toUpperCase()}.\n\nUse this one-time secure link (works ONCE):\n${latestLink.url}`
      )}`
    : '';

  return (
    <div data-testid="admin-invites-panel">
      <div className="admin-section-head">
        <div className="admin-section-title-group">
          <h3 className="admin-section-title">One-Time Admin Invite Links</h3>
          <span className="admin-section-meta">Single-use &middot; Auto-expiring &middot; SHA-256 protected</span>
        </div>
      </div>

      {error && (
        <div className="alert-box error admin-alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="alert-box success admin-alert">
          <Check size={15} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Generator Form */}
      <form onSubmit={handleCreate} className="admin-row admin-row-stacked" style={{ marginBottom: '12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
          <label className="admin-field" style={{ margin: 0 }}>
            <span className="admin-field-label">Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="admin-select"
              disabled={isPreview}
            >
              <option value="moderator">Moderator (verify &amp; support)</option>
              <option value="admin">Admin (full access)</option>
            </select>
          </label>
          <label className="admin-field" style={{ margin: 0 }}>
            <span className="admin-field-label">Expires In</span>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className="admin-select"
              disabled={isPreview}
            >
              {EXPIRY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
          <label className="admin-field" style={{ margin: 0 }}>
            <span className="admin-field-label">Label / Note (optional)</span>
            <input
              type="text"
              maxLength={80}
              placeholder="e.g. Sarah - 400L Rep"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="admin-input"
              disabled={isPreview}
            />
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn-primary btn-sm"
            disabled={isPreview || creating}
            data-testid="generate-admin-invite-btn"
          >
            <Plus size={13} /> {creating ? 'Generating...' : 'Generate One-Time Link'}
          </button>
        </div>
      </form>

      {/* Newly Generated Link Card (shown only once!) */}
      {latestLink && (
        <div
          className="admin-row admin-row-stacked"
          data-testid="generated-invite-card"
          style={{
            marginBottom: '12px',
            borderColor: 'var(--primary)',
            background: 'rgba(22, 163, 74, 0.06)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
            <Link2 size={15} color="var(--primary)" />
            <span>Share this link now — for security, it will not be shown again:</span>
          </div>
          <input
            type="text"
            readOnly
            value={latestLink.url}
            onFocus={(e) => e.target.select()}
            className="admin-input"
            style={{ fontSize: '12.5px', fontFamily: 'monospace' }}
            aria-label="Generated one-time admin invite link"
          />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => handleCopy(latestLink.url)}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary btn-sm"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              data-testid="whatsapp-invite-link"
            >
              <MessageCircle size={13} /> Send on WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* History List */}
      {isPreview ? (
        <div className="admin-empty">Sign in as an admin to generate and manage live one-time invite links.</div>
      ) : loading ? (
        <div className="admin-loading">
          <Loader2 size={18} className="admin-spin" /> Loading invite links...
        </div>
      ) : invites.length === 0 ? (
        <div className="admin-empty">No admin invite links generated yet.</div>
      ) : (
        <div className="admin-list">
          {invites.map((inv) => (
            <div key={inv._id} className="admin-row">
              <div className="admin-row-content">
                <div className="admin-row-title-line">
                  <span className="admin-pill info">{inv.role}</span>
                  <span className={statusBadgeClass(inv.status)}>{inv.status}</span>
                  {inv.label && <span className="admin-row-title">{inv.label}</span>}
                </div>
                <p className="admin-row-meta">
                  Created by {inv.createdByName || 'Admin'}
                  {inv.expiresAt && ` · Expires ${new Date(inv.expiresAt).toLocaleString()}`}
                  {inv.status === 'used' && inv.usedByName && ` · Used by ${inv.usedByName} (${inv.usedByEmail || ''})`}
                </p>
              </div>
              {inv.status === 'active' && (
                <div className="admin-row-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm btn-danger-outline"
                    onClick={() => handleRevoke(inv._id)}
                  >
                    <Ban size={12} /> Revoke
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
