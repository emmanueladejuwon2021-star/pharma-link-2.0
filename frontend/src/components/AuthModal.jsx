import React, { useState } from 'react';
import { UserPlus, LogIn, AlertCircle, Sparkles, Eye, EyeOff } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function AuthModal({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' or 'register'
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    matricNumber: '',
    level: '200L',
    identifier: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      const fullName = formData.fullName.trim();
      const email = formData.email.trim();
      const matricNumber = formData.matricNumber.trim();
      if (fullName.length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!/^[a-zA-Z0-9._%+-]+@(live\.)?unilag\.edu\.ng$/i.test(email)) {
        setError('Please use a valid UNILAG email (@live.unilag.edu.ng or @unilag.edu.ng).');
        return;
      }
      if (!/^\d{9}$/.test(matricNumber)) {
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

      setLoading(true);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            email,
            matricNumber,
            level: formData.level,
            password: formData.password
          })
        });
        const data = await parseJsonResponse(res, 'Registration failed');
        onAuthSuccess(data.token, data.user);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    const identifier = formData.identifier.trim();
    if (!identifier) {
      setError('Please enter your UNILAG email or matric number.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          password: formData.password
        })
      });
      const data = await parseJsonResponse(res, 'Login failed');
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-card" data-testid="auth-component">
      <div className="auth-header">
        <h3 className="auth-title">
          {mode === 'login' ? 'Student Sign In' : 'Create Student Account'}
        </h3>
        <p className="auth-subtitle">
          Faculty of Pharmacy, University of Lagos (200L–500L)
        </p>
      </div>

      <div className="auth-tabs">
        <button
          type="button"
          className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
          onClick={() => {
            setMode('login');
            setError(null);
            setFormData((prev) => ({ ...prev, password: '', confirmPassword: '' }));
          }}
          data-testid="tab-login"
        >
          <LogIn size={15} /> Sign In
        </button>
        <button
          type="button"
          className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
          onClick={() => {
            setMode('register');
            setError(null);
            setFormData((prev) => ({ ...prev, password: '', confirmPassword: '' }));
          }}
          data-testid="tab-register"
        >
          <UserPlus size={15} /> Register
        </button>
      </div>

      {error && (
        <div className="alert-box error" data-testid="auth-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" data-testid="auth-form">
        {mode === 'register' ? (
          <>
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                placeholder="e.g. Babatunde Adeyemi"
                value={formData.fullName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">UNILAG Student Email</label>
              <input
                id="email"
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
                <label htmlFor="matricNumber">Matric Number (9 digits)</label>
                <input
                  id="matricNumber"
                  name="matricNumber"
                  type="text"
                  placeholder="190805001"
                  maxLength={9}
                  value={formData.matricNumber}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group flex-1">
                <label htmlFor="level">Academic Level</label>
                <select
                  id="level"
                  name="level"
                  value={formData.level}
                  onChange={handleChange}
                >
                  <option value="200L">200L</option>
                  <option value="300L">300L</option>
                  <option value="400L">400L</option>
                  <option value="500L">500L</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="reg-password">Password (min 8 chars)</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  minLength={8}
                  value={formData.password}
                  onChange={handleChange}
                  style={{ width: '100%', paddingRight: '36px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  data-testid="toggle-reg-password"
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  minLength={8}
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  style={{ width: '100%', paddingRight: '36px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  data-testid="toggle-confirm-password"
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
                >
                  {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="form-group">
              <label htmlFor="identifier">UNILAG Email or Matric Number</label>
              <input
                id="identifier"
                name="identifier"
                type="text"
                placeholder="student@live.unilag.edu.ng or 190805001"
                value={formData.identifier}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  style={{ width: '100%', paddingRight: '36px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  data-testid="toggle-login-password"
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          className="submit-button"
          disabled={loading}
          data-testid="auth-submit-btn"
        >
          {loading ? 'Processing...' : mode === 'login' ? 'Sign In' : 'Create Account'}
        </button>
      </form>

      {/* GitHub Pages 1-Click UI Preview Bar */}
      <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.6rem', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
          <Sparkles size={14} color="var(--accent)" />
          Want to take a quick look? <strong>Preview the portal:</strong>
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="submit-button"
            style={{ flex: 1, minWidth: '140px', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-main)', fontSize: '0.8rem', padding: '0.55rem 0.6rem' }}
            onClick={() => onAuthSuccess('demo-student-token', {
              _id: 'demo-student-01',
              fullName: 'Chidi Okafor',
              email: 'chidi.okafor@live.unilag.edu.ng',
              matricNumber: '190805501',
              level: '400L',
              department: 'PCL',
              role: 'student',
              verificationStatus: 'verified'
            })}
            data-testid="demo-student-btn"
          >
            400L Student View
          </button>
          <button
            type="button"
            className="submit-button"
            style={{ flex: 1, minWidth: '140px', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-main)', fontSize: '0.8rem', padding: '0.55rem 0.6rem' }}
            onClick={() => onAuthSuccess('demo-admin-token', {
              _id: 'demo-admin-01',
              fullName: 'PANS Executive',
              email: 'pans.exec@live.unilag.edu.ng',
              matricNumber: '180805599',
              level: '500L',
              department: 'CPH',
              role: 'admin',
              verificationStatus: 'verified'
            })}
            data-testid="demo-admin-btn"
          >
            PANS Admin View
          </button>
        </div>
      </div>
    </div>
  );
}
