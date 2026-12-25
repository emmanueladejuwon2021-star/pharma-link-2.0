import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  ShieldAlert,
  RefreshCw,
  LogOut,
  HelpCircle,
  Camera,
  FileText,
  CheckCircle2,
  X,
  AlertCircle,
  Lock
} from 'lucide-react';
import { parseJsonResponse } from '../api/http';
import { processProofDocumentFile, processStudentPhotoFile } from '../utils/fileUpload';

const DEPARTMENT_OPTIONS = [
  { code: 'CPH', name: 'Clinical Pharmacy & Biopharmacy' },
  { code: 'PCH', name: 'Pharmaceutical Chemistry' },
  { code: 'PCT', name: 'Pharmaceutics & Pharm. Technology' },
  { code: 'PCG', name: 'Pharmacognosy' },
  { code: 'PCL', name: 'Pharmacology, Therapeutics & Toxicology' }
];

const DOC_TYPE_OPTIONS = [
  'Faculty ID Card',
  'UNILAG Student ID Card',
  'Course Registration Form (Duly Signed)',
  'Docket / Exam Slip'
];

export default function WaitingListScreen({
  user,
  token,
  onUserUpdated,
  onLogout,
  onOpenSupport
}) {
  const [statusData, setStatusData] = useState(null);
  const [checking, setChecking] = useState(false);
  const [department, setDepartment] = useState(user?.department || 'CPH');
  const [documentType, setDocumentType] = useState(DOC_TYPE_OPTIONS[0]);
  const [proofDocument, setProofDocument] = useState(null);
  const [studentPhoto, setStudentPhoto] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const submitLockRef = useRef(false);

  const checkStatus = useCallback(async ({ silent = false } = {}) => {
    if (!token) return;
    if (!silent) setChecking(true);
    try {
      const [statusRes, meRes] = await Promise.all([
        fetch('/api/verification/status', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      ]);

      if (statusRes.ok) {
        const sData = await parseJsonResponse(statusRes);
        setStatusData(sData);
      }
      if (meRes.ok) {
        const mData = await parseJsonResponse(meRes);
        if (mData?.user) {
          onUserUpdated(mData.user);
        }
      }
    } catch (_) {
      if (!silent) {
        setError('Unable to refresh verification status right now. Please check your internet connection.');
      }
    } finally {
      if (!silent) setChecking(false);
    }
  }, [token, onUserUpdated]);

  useEffect(() => {
    checkStatus({ silent: true });
    // Guard 25: Auto-check every 30s while tab is visible so students unlock seamlessly when approved
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      checkStatus({ silent: true });
    }, 30000);
    return () => clearInterval(interval);
  }, [checkStatus]);

  const effectiveStatus = statusData?.verificationStatus || user?.verificationStatus || 'pending';
  const currentRequest = statusData?.currentRequest || null;
  const isRejected = effectiveStatus === 'rejected';
  const isUnverified = effectiveStatus === 'unverified';
  const needsSubmission = isRejected || isUnverified;

  const handlePhotoSelect = async (e) => {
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

  const handleDocSelect = async (e) => {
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

  const handleResubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || uploadingDoc || uploadingPhoto) return;
    setError(null);
    setSuccessMsg(null);

    if (!proofDocument?.dataUrl) {
      setError('Please upload a clear photo or PDF of your UNILAG Pharmacy ID, course form, or exam docket.');
      return;
    }
    if (!studentPhoto?.dataUrl) {
      setError('Please upload a clear photo of yourself so admins can confirm your identity.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch('/api/verification/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          department,
          documentType,
          documentUrl: proofDocument.dataUrl,
          fileName: proofDocument.fileName,
          fileSize: proofDocument.fileSize,
          studentPhotoUrl: studentPhoto.dataUrl,
          studentPhotoName: studentPhoto.fileName
        })
      });
      const data = await parseJsonResponse(res, 'Could not resubmit verification details.');
      setSuccessMsg(data.message || 'Resubmitted! You are back on the verification waiting list.');
      setProofDocument(null);
      setStudentPhoto(null);
      setStatusData({
        verificationStatus: 'pending',
        currentRequest: data.verificationRequest
      });
      onUserUpdated({ ...user, verificationStatus: 'pending', department, avatar: studentPhoto.dataUrl });
    } catch (err) {
      setError(err.message || 'Failed to resubmit verification details.');
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  if (user?.isSuspended) {
    return (
      <div className="card" data-testid="waiting-list-screen" style={{ maxWidth: '580px', margin: '18px auto', textAlign: 'center' }}>
        <ShieldAlert size={36} style={{ color: 'var(--danger, #ef4444)', marginBottom: '10px' }} />
        <h2 className="card-title">Account Suspended</h2>
        <p className="card-subtitle" style={{ marginBottom: '16px' }}>
          Your account has been suspended by moderation. Please contact support if you believe this is a mistake.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={onOpenSupport}>
            <HelpCircle size={15} /> Help &amp; Support
          </button>
          <button type="button" className="btn-secondary" onClick={onLogout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="card"
      data-testid="waiting-list-screen"
      style={{ maxWidth: '640px', margin: '12px auto', padding: '24px' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
        {needsSubmission ? (
          <ShieldAlert size={26} style={{ color: 'var(--danger, #ef4444)', flexShrink: 0 }} />
        ) : (
          <Clock size={26} style={{ color: 'var(--accent, #eab308)', flexShrink: 0 }} />
        )}
        <div>
          <h2 className="card-title" style={{ margin: 0 }}>
            {isRejected
              ? 'Verification Needs Attention'
              : isUnverified
                ? 'Complete Verification to Unlock BD-Pharm'
                : "You're on the Verification Waiting List"}
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Website content is locked until an admin verifies you are a UNILAG Pharmacy student.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '999px',
          fontSize: '0.78rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          marginBottom: '16px',
          background: needsSubmission ? 'rgba(239, 68, 68, 0.12)' : 'rgba(234, 179, 8, 0.14)',
          color: needsSubmission ? 'var(--danger, #ef4444)' : 'var(--accent, #b45309)'
        }}
      >
        <Lock size={12} />
        {isRejected ? 'Rejected — Resubmit Required' : isUnverified ? 'Verification Required' : 'Pending Admin Review'}
      </div>

      {isRejected && currentRequest?.rejectionReason && (
        <div className="alert-box error" data-testid="rejection-reason-box" style={{ marginBottom: '16px' }}>
          <AlertCircle size={16} />
          <div>
            <strong>Admin feedback:</strong> {currentRequest.rejectionReason}
          </div>
        </div>
      )}

      {successMsg && (
        <div className="alert-box success" style={{ marginBottom: '16px' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="alert-box error" style={{ marginBottom: '16px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Summary of student details */}
      <div
        style={{
          display: 'flex',
          gap: '14px',
          alignItems: 'center',
          padding: '14px',
          borderRadius: '12px',
          border: '1px solid var(--border)',
          background: 'var(--surface-soft, var(--input-bg))',
          marginBottom: '18px',
          flexWrap: 'wrap'
        }}
      >
        {(currentRequest?.studentPhotoUrl || user?.avatar) && (
          <img
            src={currentRequest?.studentPhotoUrl || user?.avatar}
            alt="Your submitted photo"
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '10px',
              objectFit: 'cover',
              border: '1px solid var(--border)'
            }}
          />
        )}
        <div style={{ fontSize: '0.88rem', lineHeight: 1.55, minWidth: '200px', flex: 1 }}>
          <div><strong>Name:</strong> {user?.fullName}</div>
          <div><strong>Email:</strong> {user?.email}</div>
          <div>
            <strong>Matric:</strong> {user?.matricNumber} &middot; <strong>Level:</strong> {user?.level}
            {(currentRequest?.department || user?.department) && (
              <> &middot; <strong>Dept:</strong> {currentRequest?.department || user?.department}</>
            )}
          </div>
          {currentRequest?.documentType && (
            <div><strong>Document Submitted:</strong> {currentRequest.documentType}</div>
          )}
        </div>
      </div>

      {!needsSubmission ? (
        <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: '18px' }}>
          Our PANS verification team is reviewing your student details, proof document, and photo.
          This page checks automatically every 30 seconds — as soon as you are approved, the full site will unlock automatically.
        </div>
      ) : (
        <form onSubmit={handleResubmit} className="auth-form" style={{ marginBottom: '18px' }}>
          <h4 style={{ margin: '0 0 4px', fontSize: '0.96rem' }}>Submit Fresh Verification Details</h4>
          <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Fix the issue mentioned above and upload clear, readable files.
          </p>

          <div className="form-row">
            <div className="form-group flex-1">
              <label htmlFor="resubmit-dept">Department *</label>
              <select
                id="resubmit-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
              >
                {DEPARTMENT_OPTIONS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group flex-1">
              <label htmlFor="resubmit-doc-type">Proof Document Type *</label>
              <select
                id="resubmit-doc-type"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                required
              >
                {DOC_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="resubmit-doc-input">Upload Proof Document (JPG, PNG, WebP, or PDF, max 3 MB) *</label>
            {!proofDocument ? (
              <label
                htmlFor="resubmit-doc-input"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1.5px dashed var(--border-strong)',
                  background: 'var(--surface-soft, var(--input-bg))',
                  fontSize: '0.86rem',
                  cursor: 'pointer'
                }}
              >
                <FileText size={16} />
                <span>{uploadingDoc ? 'Processing document...' : 'Choose ID Card / Course Form / Docket'}</span>
              </label>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--success, #16a34a)',
                  background: 'rgba(22, 163, 74, 0.08)',
                  fontSize: '0.84rem'
                }}
              >
                <span>{proofDocument.fileName}</span>
                <button type="button" onClick={() => setProofDocument(null)} aria-label="Remove document" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <X size={16} />
                </button>
              </div>
            )}
            <input
              id="resubmit-doc-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleDocSelect}
              style={{ display: 'none' }}
            />
          </div>

          <div className="form-group">
            <label htmlFor="resubmit-photo-input">Upload Your Clear Photo / Selfie (JPG, PNG, or WebP, max 2 MB) *</label>
            {!studentPhoto ? (
              <label
                htmlFor="resubmit-photo-input"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1.5px dashed var(--border-strong)',
                  background: 'var(--surface-soft, var(--input-bg))',
                  fontSize: '0.86rem',
                  cursor: 'pointer'
                }}
              >
                <Camera size={16} />
                <span>{uploadingPhoto ? 'Processing photo...' : 'Upload a Clear Photo of Yourself'}</span>
              </label>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--success, #16a34a)',
                  background: 'rgba(22, 163, 74, 0.08)',
                  fontSize: '0.84rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <img src={studentPhoto.dataUrl} alt="New student photo preview" style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover' }} />
                  <span>{studentPhoto.fileName}</span>
                </div>
                <button type="button" onClick={() => setStudentPhoto(null)} aria-label="Remove photo" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <X size={16} />
                </button>
              </div>
            )}
            <input
              id="resubmit-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoSelect}
              style={{ display: 'none' }}
            />
          </div>

          <button
            type="submit"
            className="submit-button"
            disabled={submitting || uploadingDoc || uploadingPhoto}
            data-testid="resubmit-verification-btn"
          >
            {submitting ? 'Submitting...' : 'Resubmit for Admin Review'}
          </button>
        </form>
      )}

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={() => checkStatus({ silent: false })}
          disabled={checking}
          data-testid="check-verification-status-btn"
        >
          <RefreshCw size={14} className={checking ? 'admin-spin' : ''} />
          {checking ? 'Checking...' : 'Check Status'}
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={onOpenSupport}
        >
          <HelpCircle size={14} /> Help &amp; Support
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={onLogout}
          data-testid="waiting-list-logout-btn"
        >
          <LogOut size={14} /> Sign Out
        </button>
      </div>
    </div>
  );
}
