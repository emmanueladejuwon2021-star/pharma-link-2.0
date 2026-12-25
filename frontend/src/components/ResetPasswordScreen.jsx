import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function ResetPasswordScreen({ resetToken, onDone }) {
  const [validating, setValidating] = useState(true);
  const [tokenInfo, setTokenInfo] = useState(null);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');

  useEffect(() => {
    let active = true;
    setValidating(true);
    setError('');

    fetch(`/api/auth/reset-password/${encodeURIComponent(resetToken)}`)
      .then((res) => parseJsonResponse(res, 'This reset link is invalid or expired.'))
      .then((data) => {
        if (!active) return;
        if (data?.valid) {
          setTokenInfo(data);
        } else {
          setError(data?.message || 'This reset link is invalid or expired.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'This reset link is invalid or expired.');
      })
      .finally(() => {
        if (active) setValidating(false);
      });

    return () => {
      active = false;
    };
  }, [resetToken]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/auth/reset-password/${encodeURIComponent(resetToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, confirmPassword })
      });
      const data = await parseJsonResponse(res, 'Could not reset password.');
      setDoneMessage(data.message || 'Your password has been reset! You can now sign in.');
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-card" data-testid="reset-password-screen">
      <div className="auth-header">
        <div
          style={{
            width: '44px',
            height: '44px',
            margin: '0 auto 10px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(4, 120, 87, 0.12)',
            color: 'var(--primary, #047857)'
          }}
        >
          <Lock size={22} />
        </div>
        <h3 className="auth-title">Set a New Password</h3>
        <p className="auth-subtitle">
          {tokenInfo?.fullName
            ? `One-time reset link for ${tokenInfo.fullName}`
            : 'BD-Pharm secure account recovery'}
        </p>
      </div>

      {validating ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px 0', color: 'var(--text-muted)' }}>
          <Loader2 size={16} className="admin-spin" />
          <span>Checking your reset link...</span>
        </div>
      ) : doneMessage ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="alert-box success" data-testid="reset-password-done">
            <CheckCircle2 size={16} />
            <span>{doneMessage}</span>
          </div>
          <button type="button" className="submit-button" onClick={onDone}>
            Go to Sign In
          </button>
        </div>
      ) : !tokenInfo ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="alert-box error">
            <AlertCircle size={16} />
            <span>{error || 'This password reset link is no longer valid.'}</span>
          </div>
          <button type="button" className="btn-secondary" onClick={onDone} style={{ width: '100%' }}>
            Back to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="auth-form">
          {error && (
            <div className="alert-box error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="reset-new-password">New Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 8 characters"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                style={{ width: '100%', paddingRight: '36px' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reset-confirm-password">Confirm New Password</label>
            <input
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Re-type your new password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              style={{ width: '100%' }}
              required
            />
          </div>

          <button type="submit" className="submit-button" disabled={submitting}>
            {submitting ? 'Saving Password...' : 'Save New Password'}
          </button>

          <button
            type="button"
            onClick={onDone}
            style={{ width: '100%', marginTop: '8px', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.84rem', cursor: 'pointer', padding: '6px' }}
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
