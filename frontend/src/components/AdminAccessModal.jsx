import React, { useEffect, useState } from 'react';
import { ShieldAlert, Eye, EyeOff, AlertCircle, X, Lock } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function AdminAccessModal({ isOpen, onClose, onAdminAuthSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setShowPassword(false);
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier) {
      setError('Please enter your admin email or matric number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password
        })
      });
      const data = await parseJsonResponse(res, 'Admin sign-in failed');
      const role = data?.user?.role;

      if (role !== 'admin' && role !== 'moderator') {
        setError('This account does not have admin privileges.');
        return;
      }

      setPassword('');
      onAdminAuthSuccess(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to sign in as admin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-access-title"
      data-testid="admin-access-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        className="modal-content"
        style={{ maxWidth: '420px', padding: '22px 24px' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: 'var(--accent, #eab308)' }} />
            <h3
              id="admin-access-title"
              style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}
            >
              Admin Access
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close admin access dialog"
            data-testid="admin-access-close-btn"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              padding: '4px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        <p
          style={{
            margin: '0 0 16px',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            lineHeight: 1.45
          }}
        >
          Sign in with an authorized administrator or moderator account to open the Admin Console.
        </p>

        {error && (
          <div className="alert-box error" data-testid="admin-access-error" style={{ marginBottom: '12px' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" data-testid="admin-access-form">
          <div className="form-group">
            <label htmlFor="admin-identifier">Admin Email or Matric Number</label>
            <input
              id="admin-identifier"
              name="identifier"
              type="text"
              placeholder="admin@unilag.edu.ng"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (error) setError(null);
              }}
              autoComplete="username"
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="admin-password">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                autoComplete="current-password"
                style={{ width: '100%', paddingRight: '36px' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                data-testid="toggle-admin-password"
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  padding: '2px'
                }}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="submit-button"
            disabled={loading}
            data-testid="admin-access-submit-btn"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Lock size={14} />
            {loading ? 'Verifying...' : 'Open Admin Console'}
          </button>
        </form>
      </div>
    </div>
  );
}
