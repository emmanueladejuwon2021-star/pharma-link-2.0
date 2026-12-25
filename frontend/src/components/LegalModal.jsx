import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, Lock, FileText } from 'lucide-react';

const TABS = [
  { id: 'guidelines', label: 'Guidelines', icon: ShieldCheck },
  { id: 'privacy', label: 'Privacy', icon: Lock },
  { id: 'terms', label: 'Terms', icon: FileText }
];

export default function LegalModal({ isOpen, initialTab = 'guidelines', onClose }) {
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    if (isOpen) setTab(initialTab || 'guidelines');
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="BD-Pharm Policies and Guidelines"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content" style={{ maxWidth: '560px', width: '94vw', maxHeight: '84vh', overflowY: 'auto' }} data-testid="legal-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '1.08rem' }}>BD-Pharm Policies</h3>
          <button type="button" className="btn-icon-close" onClick={onClose} aria-label="Close policies">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => setTab(id)}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        <div style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {tab === 'guidelines' && (
            <>
              <p style={{ margin: 0 }}><strong>Community Guidelines (Faculty of Pharmacy, UNILAG)</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li><strong>Verified Pharmacy Students Only:</strong> Accounts are strictly for verified 200L–500L UNILAG Faculty of Pharmacy students and authorized faculty/PANS executives.</li>
                <li><strong>Academic Integrity:</strong> Never share leaked exam papers, malpractice tools, or unverified medical/drug misinformation.</li>
                <li><strong>Respectful Conduct:</strong> Harassment, hate speech, bullying, impersonation, and unsolicited commercial spam are not allowed.</li>
                <li><strong>Moderation:</strong> Admins may remove violating posts with a reason sent to the author, or suspend accounts for repeated violations. Use the <strong>Report</strong> or <strong>Block/Mute</strong> tools anytime.</li>
              </ul>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <p style={{ margin: 0 }}><strong>Privacy Policy</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li><strong>Data We Collect:</strong> Your name, UNILAG email, matric number, level, profile photo, verification proof document, and content you choose to post or send.</li>
                <li><strong>Verification Documents:</strong> Your ID card/course form/docket is used strictly by authorized PANS admins to confirm student status and is never shown to other students.</li>
                <li><strong>Privacy Controls:</strong> You control whether peers can see your email, matric number, social links, online status, read receipts, and who can message you under <strong>Profile → Privacy</strong>.</li>
                <li><strong>Account Deletion:</strong> You may permanently deactivate/delete your account at any time under <strong>Profile → Account Security</strong>.</li>
              </ul>
            </>
          )}

          {tab === 'terms' && (
            <>
              <p style={{ margin: 0 }}><strong>Terms of Use</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>By registering on BD-Pharm, you confirm that your submitted student details and identity documents are genuine and belong to you.</li>
                <li>Content shared in the Academic Vault is for personal study and educational collaboration among UNILAG Pharmacy students.</li>
                <li>Medical discussions on BD-Pharm are for student education and do not substitute for licensed clinical advice.</li>
                <li>PANS UNILAG reserves the right to update these terms as the platform grows.</li>
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
