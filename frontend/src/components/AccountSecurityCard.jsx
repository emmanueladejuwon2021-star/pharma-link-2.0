import React, { useState } from 'react';
import { KeyRound, Trash2, CheckCircle2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function AccountSecurityCard({ token, user }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState('');

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (newPassword.length < 8) {
      setPwErr('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await parseJsonResponse(res, 'Could not change password.');
      setPwMsg(data.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwErr(err.message || 'Could not change password.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDelErr('');
    if (!deletePassword) {
      setDelErr('Enter your current password to confirm account deletion.');
      return;
    }
    setDelBusy(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ password: deletePassword })
      });
      await parseJsonResponse(res, 'Could not delete account.');
      try {
        localStorage.removeItem('pharmalink_token');
        localStorage.removeItem('pharmalink_user');
      } catch (_) {}
      window.location.hash = '';
      window.location.reload();
    } catch (err) {
      setDelErr(err.message || 'Could not delete account.');
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <section className="card" data-testid="account-security-card" style={{ marginTop: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <KeyRound size={16} color="var(--primary)" />
        <h3 className="card-title" style={{ margin: 0, fontSize: '0.98rem' }}>Account Security</h3>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Update your login password anytime to keep your BD-Pharm account secure.
      </p>

      {pwMsg && (
        <div className="alert-box success" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <CheckCircle2 size={14} /> <span>{pwMsg}</span>
        </div>
      )}
      {pwErr && (
        <div className="alert-box error" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <AlertCircle size={14} /> <span>{pwErr}</span>
        </div>
      )}

      <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="sec-current-pw">Current Password</label>
          <div style={{ position: 'relative' }}>
            <input
              id="sec-current-pw"
              type={showPw ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              style={{ width: '100%', paddingRight: '36px' }}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
              style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group flex-1" style={{ marginBottom: 0 }}>
            <label htmlFor="sec-new-pw">New Password</label>
            <input
              id="sec-new-pw"
              type={showPw ? 'text' : 'password'}
              minLength={8}
              placeholder="Min. 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
              style={{ width: '100%' }}
            />
          </div>
          <div className="form-group flex-1" style={{ marginBottom: 0 }}>
            <label htmlFor="sec-confirm-pw">Confirm New Password</label>
            <input
              id="sec-confirm-pw"
              type={showPw ? 'text' : 'password'}
              minLength={8}
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              style={{ width: '100%' }}
            />
          </div>
        </div>

        <div>
          <button type="submit" className="btn-primary btn-sm" disabled={pwBusy} data-testid="change-password-btn">
            {pwBusy ? 'Updating Password...' : 'Update Password'}
          </button>
        </div>
      </form>

      {!user?.isSuperAdmin && (
        <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <strong style={{ fontSize: '0.86rem', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Trash2 size={14} /> Delete Account
              </strong>
              <small style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                Permanently deactivate your BD-Pharm profile and sign out.
              </small>
            </div>
            {!showDeleteConfirm && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                style={{ color: '#dc2626', borderColor: 'rgba(220,38,38,0.35)' }}
                onClick={() => setShowDeleteConfirm(true)}
                data-testid="open-delete-account-btn"
              >
                Delete My Account
              </button>
            )}
          </div>

          {showDeleteConfirm && (
            <form onSubmit={handleDeleteAccount} style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {delErr && (
                <div className="alert-box error" style={{ fontSize: '0.8rem' }}>
                  <AlertCircle size={14} /> <span>{delErr}</span>
                </div>
              )}
              <input
                type="password"
                placeholder="Enter current password to confirm deletion"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                required
                aria-label="Confirm password to delete account"
                style={{ width: '100%' }}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="btn-primary btn-sm"
                  style={{ background: '#dc2626', borderColor: '#dc2626' }}
                  disabled={delBusy}
                  data-testid="confirm-delete-account-btn"
                >
                  {delBusy ? 'Deleting...' : 'Yes, Delete My Account'}
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeletePassword('');
                    setDelErr('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
