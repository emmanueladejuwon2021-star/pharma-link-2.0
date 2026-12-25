import React, { useEffect, useState } from 'react';
import { Trash2, X, AlertTriangle } from 'lucide-react';

export const DELETE_POST_TEMPLATES = [
  'Spam or unwanted self-promotion',
  'Misinformation or unsafe pharmacy advice',
  'Harassment, bullying, or hate speech',
  'Off-topic or irrelevant content',
  'Duplicate post',
  'Privacy violation (sharing private info/IDs)',
  'Academic dishonesty or exam leak'
];

export default function DeletePostModal({ isOpen, postTitle, onConfirm, onClose, deleting = false }) {
  const [selectedReason, setSelectedReason] = useState(DELETE_POST_TEMPLATES[0]);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setSelectedReason(DELETE_POST_TEMPLATES[0]);
      setNote('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, deleting, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Remove student post"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div className="modal-content" style={{ maxWidth: '460px', padding: '20px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger, #ef4444)' }}>
            <AlertTriangle size={18} />
            <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Remove Post &amp; Notify Author</h3>
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose} disabled={deleting} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {postTitle ? `Removing "${postTitle.slice(0, 70)}". ` : ''}
          Choose a template reason below — the poster will receive a notification explaining why it was removed.
        </p>

        <div className="admin-reject-presets" style={{ marginBottom: '12px' }}>
          {DELETE_POST_TEMPLATES.map((tpl) => (
            <button
              key={tpl}
              type="button"
              className={`admin-preset-chip ${selectedReason === tpl ? 'active' : ''}`}
              onClick={() => setSelectedReason(tpl)}
            >
              {tpl}
            </button>
          ))}
        </div>

        <div className="form-group" style={{ marginBottom: '14px' }}>
          <label htmlFor="delete-post-note" style={{ fontSize: '0.82rem' }}>Optional extra note for the student</label>
          <textarea
            id="delete-post-note"
            rows={2}
            maxLength={300}
            placeholder="Add any extra context (optional)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary btn-sm btn-danger"
            disabled={deleting}
            onClick={() => onConfirm({ reason: selectedReason, note: note.trim() })}
            data-testid="confirm-admin-delete-post-btn"
          >
            <Trash2 size={13} /> {deleting ? 'Removing...' : 'Remove & Notify'}
          </button>
        </div>
      </div>
    </div>
  );
}
