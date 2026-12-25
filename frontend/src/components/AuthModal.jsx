import React, { useRef, useState } from 'react';
import {
  UserPlus,
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  Camera,
  FileText,
  CheckCircle2,
  X,
  Clock
} from 'lucide-react';
import { parseJsonResponse } from '../api/http';
import { processProofDocumentFile, processStudentPhotoFile } from '../utils/fileUpload';

const DOC_TYPE_OPTIONS = [
  'Faculty ID Card',
  'UNILAG Student ID Card',
  'Course Registration Form (Duly Signed)',
  'Docket / Exam Slip'
];

export default function AuthModal({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' or 'register'
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    matricNumber: '',
    level: '200L',
    documentType: DOC_TYPE_OPTIONS[0],
    identifier: '',
    password: '',
    confirmPassword: ''
  });
  const [studentPhoto, setStudentPhoto] = useState(null); // { dataUrl, fileName, fileSize }
  const [proofDocument, setProofDocument] = useState(null); // { dataUrl, fileName, fileSize }
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [forgotNote, setForgotNote] = useState('');
  const [resetSuccess, setResetSuccess] = useState(null);
  const submitLockRef = useRef(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'matricNumber' ? value.replace(/\D/g, '').slice(0, 9) : value;
    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    if (error) setError(null);
  };

  const handleStudentPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const processed = await processStudentPhotoFile(file);
      setStudentPhoto(processed);
    } catch (err) {
      setStudentPhoto(null);
      setError(err.message || 'Could not process student photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleProofDocumentChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingDoc(true);
    try {
      const processed = await processProofDocumentFile(file);
      setProofDocument(processed);
    } catch (err) {
      setProofDocument(null);
      setError(err.message || 'Could not process proof document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || uploadingPhoto || uploadingDoc) return;
    setError(null);

    if (mode === 'register') {
      const fullName = formData.fullName.trim().replace(/\s+/g, ' ');
      const email = formData.email.trim().toLowerCase();
      const matricNumber = formData.matricNumber.trim();
      const nameParts = fullName.split(' ');

      if (
        fullName.length < 4 ||
        nameParts.length < 2 ||
        !nameParts.every((part) => part.length >= 2 && /^[A-Za-zÀ-ÖØ-öø-ÿ.'-]+$/.test(part))
      ) {
        setError('Please enter your full name (first and last name, letters only) as it appears on your UNILAG ID.');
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
      if (!formData.documentType) {
        setError('Please choose your proof document type.');
        return;
      }
      if (!proofDocument?.dataUrl) {
        setError('Please upload a clear photo or PDF of your UNILAG Pharmacy ID, course form, or exam docket.');
        return;
      }
      if (!studentPhoto?.dataUrl) {
        setError('Please upload a clear photo of yourself so admins can confirm your identity.');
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

      submitLockRef.current = true;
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
            documentType: formData.documentType,
            documentUrl: proofDocument.dataUrl,
            fileName: proofDocument.fileName,
            fileSize: proofDocument.fileSize,
            studentPhotoUrl: studentPhoto.dataUrl,
            studentPhotoName: studentPhoto.fileName,
            password: formData.password,
            confirmPassword: formData.confirmPassword
          })
        });
        const data = await parseJsonResponse(res, 'Registration failed');
        onAuthSuccess(data.token, data.user);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
        submitLockRef.current = false;
      }
      return;
    }

    if (mode === 'forgot') {
      const identifier = formData.identifier.trim();
      if (!identifier || identifier.length < 4) {
        setError('Please enter your UNILAG email or 9-digit matric number.');
        return;
      }
      submitLockRef.current = true;
      setLoading(true);
      setResetSuccess(null);
      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, note: forgotNote.trim() })
        });
        const data = await parseJsonResponse(res, 'Could not submit reset request');
        setResetSuccess(data.message || 'Password reset request sent to PANS admins.');
        setForgotNote('');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
        submitLockRef.current = false;
      }
      return;
    }

    const identifier = formData.identifier.trim();
    if (!identifier) {
      setError('Please enter your UNILAG email or matric number.');
      return;
    }
    if (!formData.password) {
      setError('Please enter your password.');
      return;
    }

    submitLockRef.current = true;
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
      submitLockRef.current = false;
    }
  };

  return (
    <div className="auth-card" data-testid="auth-component">
      <div className="auth-header">
        <h3 className="auth-title">
          {mode === 'login'
            ? 'Student Sign In'
            : mode === 'forgot'
            ? 'Reset Password Help'
            : 'Apply for Verification'}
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

      {mode === 'register' && (
        <div
          className="alert-box info"
          data-testid="waitlist-register-notice"
          style={{
            marginBottom: '14px',
            display: 'flex',
            gap: '8px',
            alignItems: 'flex-start',
            fontSize: '0.84rem',
            lineHeight: 1.45,
            background: 'rgba(234, 179, 8, 0.1)',
            border: '1px solid rgba(234, 179, 8, 0.35)',
            color: 'var(--text-main)'
          }}
        >
          <Clock size={16} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--accent, #eab308)' }} />
          <span>
            <strong>Approval Required:</strong> New accounts are placed on a verification waiting list.
            Submit all required UNILAG Pharmacy details and your photo below — content unlocks only after an admin approves you.
          </span>
        </div>
      )}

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
              <label htmlFor="fullName">Full Name (matching your UNILAG ID) *</label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                placeholder="e.g. Babatunde Adeyemi"
                value={formData.fullName}
                onChange={handleChange}
                autoComplete="name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">UNILAG Student Email *</label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="student@live.unilag.edu.ng"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label htmlFor="matricNumber">Matric Number (9 digits) *</label>
                <input
                  id="matricNumber"
                  name="matricNumber"
                  type="text"
                  inputMode="numeric"
                  placeholder="190805001"
                  maxLength={9}
                  value={formData.matricNumber}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group flex-1">
                <label htmlFor="level">Academic Level *</label>
                <select
                  id="level"
                  name="level"
                  value={formData.level}
                  onChange={handleChange}
                  required
                >
                  <option value="200L">200L</option>
                  <option value="300L">300L</option>
                  <option value="400L">400L</option>
                  <option value="500L">500L</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="documentType">Proof of Studentship Document Type *</label>
              <select
                id="documentType"
                name="documentType"
                value={formData.documentType}
                onChange={handleChange}
                required
              >
                {DOC_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            {/* Proof Document Upload */}
            <div className="form-group">
              <label htmlFor="proofDocumentInput">Upload Proof Document (JPG, PNG, WebP, or PDF, max 3 MB) *</label>
              {!proofDocument ? (
                <label
                  htmlFor="proofDocumentInput"
                  data-testid="upload-proof-doc-label"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1.5px dashed var(--border-strong)',
                    background: 'var(--surface-soft, var(--input-bg))',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    textAlign: 'center'
                  }}
                >
                  <FileText size={16} />
                  <span>{uploadingDoc ? 'Processing document...' : 'Choose ID Card / Course Form / Docket'}</span>
                </label>
              ) : (
                <div
                  data-testid="proof-doc-preview"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--success, #16a34a)',
                    background: 'rgba(22, 163, 74, 0.08)',
                    fontSize: '0.84rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <CheckCircle2 size={16} style={{ color: 'var(--success, #16a34a)', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {proofDocument.fileName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProofDocument(null)}
                    aria-label="Remove proof document"
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              <input
                id="proofDocumentInput"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleProofDocumentChange}
                data-testid="proof-document-input"
                style={{ display: 'none' }}
              />
            </div>

            {/* Student Selfie / Photo Upload */}
            <div className="form-group">
              <label htmlFor="studentPhotoInput">Upload Your Clear Photo / Selfie (JPG, PNG, or WebP, max 2 MB) *</label>
              {!studentPhoto ? (
                <label
                  htmlFor="studentPhotoInput"
                  data-testid="upload-student-photo-label"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1.5px dashed var(--border-strong)',
                    background: 'var(--surface-soft, var(--input-bg))',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    textAlign: 'center'
                  }}
                >
                  <Camera size={16} />
                  <span>{uploadingPhoto ? 'Processing photo...' : 'Upload a Clear Photo of Yourself'}</span>
                </label>
              ) : (
                <div
                  data-testid="student-photo-preview"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--success, #16a34a)',
                    background: 'rgba(22, 163, 74, 0.08)',
                    fontSize: '0.84rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <img
                      src={studentPhoto.dataUrl}
                      alt="Student preview"
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid var(--border)'
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {studentPhoto.fileName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStudentPhoto(null)}
                    aria-label="Remove student photo"
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              <input
                id="studentPhotoInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleStudentPhotoChange}
                data-testid="student-photo-input"
                style={{ display: 'none' }}
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-password">Password (min 8 chars) *</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  minLength={8}
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="new-password"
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
              <label htmlFor="confirmPassword">Confirm Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  minLength={8}
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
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
        ) : mode === 'forgot' ? (
          <>
            {resetSuccess && (
              <div className="alert-box success" data-testid="forgot-password-success">
                <CheckCircle2 size={16} />
                <span>{resetSuccess}</span>
              </div>
            )}
            <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
              Enter your UNILAG email or matric number. PANS UNILAG admins will receive a private ticket to verify your identity and help you regain access.
            </p>
            <div className="form-group">
              <label htmlFor="forgot-identifier">UNILAG Email or Matric Number</label>
              <input
                id="forgot-identifier"
                name="identifier"
                type="text"
                placeholder="student@live.unilag.edu.ng or 190805001"
                value={formData.identifier}
                onChange={handleChange}
                autoComplete="username"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="forgot-note">Optional Note (e.g. phone/WhatsApp to reach you)</label>
              <textarea
                id="forgot-note"
                rows={2}
                placeholder="Optional: best way for an admin to confirm it's you"
                value={forgotNote}
                onChange={(e) => setForgotNote(e.target.value)}
                style={{ width: '100%', resize: 'vertical' }}
              />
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
                autoComplete="username"
                required
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label htmlFor="login-password" style={{ marginBottom: 0 }}>Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setResetSuccess(null);
                  }}
                  data-testid="forgot-password-link"
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Forgot password?
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="current-password"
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
          disabled={loading || uploadingPhoto || uploadingDoc}
          data-testid="auth-submit-btn"
        >
          {loading
            ? mode === 'register'
              ? 'Submitting Application...'
              : mode === 'forgot'
              ? 'Sending Request...'
              : 'Signing In...'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'forgot'
              ? 'Request Password Reset'
              : 'Submit for Verification'}
        </button>

        {mode === 'forgot' && (
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setResetSuccess(null);
            }}
            style={{ width: '100%', marginTop: '8px', background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', padding: '6px' }}
          >
            Back to Sign In
          </button>
        )}
      </form>
    </div>
  );
}
