import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, AlertCircle, Loader2, Eye, EyeOff, UserPlus, LogIn, X } from 'lucide-react';
import { validateAdminInvite, redeemAdminInvite } from '../api/adminInvites';

export default function AdminInviteScreen({ inviteToken, currentUser, onAuthSuccess, onClose }) {
  const [validating, setValidating] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [mode, setMode] = useState(currentUser ? 'existing' : 'register'); // 'register' | 'existing'
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    matricNumber: '',
    level: '300L',
    identifier: currentUser?.email || '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submitLockRef = useRef(false);

  useEffect(() => {
    let active = true;
    setValidating(true);
    setValidationError('');
    validateAdminInvite(inviteToken)
      .then((data) => {
        if (!active) return;
        setInviteInfo(data.invite);
      })
      .catch((err) => {
        if (!active) return;
        setValidationError(err.message || 'This invite link is invalid or has expired.');
      })
      .finally(() => {
        if (active) setValidating(false);
      });
    return () => {
      active = false;
    };
  }, [inviteToken]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'matricNumber' ? value.replace(/\D/g, '').slice(0, 9) : value;
    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setError('');

    if (mode === 'register') {
      if (!/^[a-zA-Z0-9._%+-]+@(live\.)?unilag\.edu\.ng$/i.test(formData.email.trim())) {
        setError('Please enter a valid UNILAG email (@live.unilag.edu.ng or @unilag.edu.ng).');
        return;
      }
      if (!/^\d{9}$/.test(formData.matricNumber.trim())) {
        setError('Matric number must be exactly 9 digits.');
        return;
      }
      if (formData.password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!formData.identifier.trim() || !formData.password) {
      setError('Please enter your email/matric number and password.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const payload =
        mode === 'register'
          ? {
              token: inviteToken,
              mode: 'register',
              fullName: formData.fullName.trim(),
              email: formData.email.trim().toLowerCase(),
              matricNumber: formData.matricNumber.trim(),
              level: formData.level,
              password: formData.password,
              confirmPassword: formData.confirmPassword
            }
          : {
              token: inviteToken,
              mode: 'existing',
              identifier: formData.identifier.trim(),
              password: formData.password
            };

      const data = await redeemAdminInvite(payload);
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message || 'Unable to accept this invite link.');
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <div className="auth-card" data-testid="admin-invite-screen" style={{ maxWidth: '480px', margin: '12px auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={20} style={{ color: 'var(--primary)' }} />
          <h3 className="auth-title" style={{ margin: 0 }}>One-Time Admin Invite</h3>
        </div>
        <button type="button" onClick={onClose} className="btn-icon-close" aria-label="Close invite">
          <X size={16} />
        </button>
      </div>

      {validating ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '20px 0', color: 'var(--text-muted)' }}>
          <Loader2 size={16} className="admin-spin" /> Checking invite link...
        </div>
      ) : validationError ? (
        <div>
          <div className="alert-box error" style={{ marginBottom: '14px' }}>
            <AlertCircle size={16} />
            <span>{validationError}</span>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
            Return to BD-Pharm
          </button>
        </div>
      ) : (
        <>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'var(--surface-soft, var(--input-bg))',
              fontSize: '0.84rem',
              lineHeight: 1.45,
              marginBottom: '14px'
            }}
          >
            <div>
              You&apos;ve been invited by <strong>{inviteInfo?.createdByName || 'Super Admin'}</strong> as{' '}
              <strong style={{ textTransform: 'uppercase' }}>{inviteInfo?.role}</strong>
              {inviteInfo?.label ? ` (${inviteInfo.label})` : ''}.
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '3px' }}>
              Single-use link &middot; Expires {new Date(inviteInfo?.expiresAt).toLocaleString()}
            </div>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              <UserPlus size={14} /> New Account
            </button>
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'existing' ? 'active' : ''}`}
              onClick={() => {
                setMode('existing');
                setError('');
              }}
            >
              <LogIn size={14} /> Existing Account
            </button>
          </div>

          {error && (
            <div className="alert-box error" style={{ marginBottom: '12px' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'register' ? (
              <>
                <div className="form-group">
                  <label htmlFor="invite-fullName">Full Name *</label>
                  <input
                    id="invite-fullName"
                    name="fullName"
                    type="text"
                    placeholder="e.g. Sarah Adeyemi"
                    value={formData.fullName}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="invite-email">UNILAG Email *</label>
                  <input
                    id="invite-email"
                    name="email"
                    type="email"
                    placeholder="student@live.unilag.edu.ng"
                    value={formData.email}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-row">
                  <div className="form-group flex-1">
                    <label htmlFor="invite-matric">Matric Number *</label>
                    <input
                      id="invite-matric"
                      name="matricNumber"
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      placeholder="190805001"
                      value={formData.matricNumber}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label htmlFor="invite-level">Level *</label>
                    <select id="invite-level" name="level" value={formData.level} onChange={handleChange}>
                      <option value="200L">200L</option>
                      <option value="300L">300L</option>
                      <option value="400L">400L</option>
                      <option value="500L">500L</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="invite-password">Password (min 8 chars) *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="invite-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={handleChange}
                      style={{ width: '100%', paddingRight: '36px' }}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="invite-confirm">Confirm Password *</label>
                  <input
                    id="invite-confirm"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label htmlFor="invite-identifier">Your UNILAG Email or Matric Number *</label>
                  <input
                    id="invite-identifier"
                    name="identifier"
                    type="text"
                    value={formData.identifier}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="invite-existing-password">Your Current Password *</label>
                  <input
                    id="invite-existing-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={handleChange}
                    required
                  />
                </div>
              </>
            )}

            <button type="submit" className="submit-button" disabled={submitting}>
              {submitting
                ? 'Activating Access...'
                : mode === 'register'
                  ? `Create ${inviteInfo?.role === 'admin' ? 'Admin' : 'Moderator'} Account`
                  : `Upgrade to ${inviteInfo?.role === 'admin' ? 'Admin' : 'Moderator'}`}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
