import React, { useEffect, useState } from 'react';
import { HelpCircle, MessageSquare, LifeBuoy, X, Trash2 } from 'lucide-react';
import {
  fetchFaqs,
  createFaq,
  deleteFaq,
  createSupportTicket,
  fetchSupportTickets,
  updateSupportTicket,
  submitFeedback,
  fetchFeedback,
  updateFeedback
} from '../api/support';

const TICKET_CATEGORIES = ['account', 'verification', 'technical', 'content', 'other'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const FEEDBACK_TYPES = ['suggestion', 'bug', 'compliment', 'other'];
const FEEDBACK_STATUSES = ['new', 'reviewed', 'planned', 'dismissed'];

export default function HelpSupportModal({ isOpen, onClose, token, currentUser }) {
  const isAdmin = currentUser?.role === 'admin';
  const [tab, setTab] = useState('faq');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // FAQ state
  const [faqs, setFaqs] = useState([]);
  const [faqQuery, setFaqQuery] = useState('');
  const [faqForm, setFaqForm] = useState({ question: '', answer: '', category: 'General' });

  // Tickets state
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ subject: '', message: '', category: 'other' });

  // Feedback state
  const [feedbackList, setFeedbackList] = useState([]);
  const [feedbackForm, setFeedbackForm] = useState({ type: 'suggestion', message: '', rating: '' });

  async function loadFaqs(q = faqQuery) {
    try {
      const data = await fetchFaqs({ q, all: isAdmin, token });
      setFaqs(data.faqs || []);
    } catch (err) {
      setError(err.message || 'Failed to load FAQs.');
    }
  }

  async function loadTickets() {
    try {
      const data = await fetchSupportTickets({ token });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message || 'Failed to load support tickets.');
    }
  }

  async function loadFeedback() {
    if (!isAdmin) return;
    try {
      const data = await fetchFeedback({ token });
      setFeedbackList(data.feedback || []);
    } catch (err) {
      setError(err.message || 'Failed to load feedback.');
    }
  }

  useEffect(() => {
    if (!isOpen || !token) return;
    setError('');
    setNotice('');
    if (tab === 'faq') loadFaqs();
    if (tab === 'tickets') loadTickets();
    if (tab === 'feedback') loadFeedback();
  }, [isOpen, tab, token]);

  if (!isOpen) return null;

  async function handleCreateFaq(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await createFaq(faqForm, { token });
      setFaqForm({ question: '', answer: '', category: 'General' });
      setNotice('FAQ item created.');
      loadFaqs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteFaq(id) {
    setError('');
    try {
      await deleteFaq(id, { token });
      setFaqs((prev) => prev.filter((f) => f._id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmitTicket(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await createSupportTicket(ticketForm, { token });
      setTicketForm({ subject: '', message: '', category: 'other' });
      setNotice('Support ticket submitted.');
      loadTickets();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateTicketStatus(id, status) {
    setError('');
    try {
      const data = await updateSupportTicket(id, { status }, { token });
      setTickets((prev) => prev.map((t) => (t._id === id ? data.ticket : t)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmitFeedback(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        type: feedbackForm.type,
        message: feedbackForm.message,
        ...(feedbackForm.rating ? { rating: Number(feedbackForm.rating) } : {})
      };
      await submitFeedback(payload, { token });
      setFeedbackForm({ type: 'suggestion', message: '', rating: '' });
      setNotice('Thank you for your feedback!');
      if (isAdmin) loadFeedback();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateFeedbackStatus(id, status) {
    setError('');
    try {
      const data = await updateFeedback(id, { status }, { token });
      setFeedbackList((prev) => prev.map((f) => (f._id === id ? data.feedback : f)));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Help and Support">
      <div className="modal-content" style={{ maxWidth: '720px', maxHeight: '85vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HelpCircle size={20} /> Help, Support & Feedback
          </h3>
          <button type="button" className="btn-secondary" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <button type="button" className={tab === 'faq' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('faq')}>
            <HelpCircle size={14} /> FAQs
          </button>
          <button type="button" className={tab === 'tickets' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('tickets')}>
            <LifeBuoy size={14} /> Support Tickets
          </button>
          <button type="button" className={tab === 'feedback' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('feedback')}>
            <MessageSquare size={14} /> Feedback
          </button>
        </div>

        {error && <div className="alert-box error" style={{ marginBottom: '12px' }}>{error}</div>}
        {notice && <div className="alert-box success" style={{ marginBottom: '12px' }}>{notice}</div>}

        {!token && (
          <p style={{ opacity: 0.8 }}>Please sign in to browse FAQs, open support tickets, or send feedback.</p>
        )}

        {token && tab === 'faq' && (
          <div>
            <form onSubmit={(e) => { e.preventDefault(); loadFaqs(faqQuery); }} style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <input
                type="text"
                placeholder="Search FAQs..."
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn-secondary">Search</button>
            </form>

            {faqs.length === 0 ? (
              <p style={{ opacity: 0.7 }}>No FAQ items found.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                {faqs.map((faq) => (
                  <div key={faq._id} className="card" style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <strong>{faq.question}</strong>
                      {isAdmin && (
                        <button type="button" className="btn-secondary" onClick={() => handleDeleteFaq(faq._id)} aria-label="Delete FAQ">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '14px' }}>{faq.answer}</p>
                    <small style={{ opacity: 0.6 }}>{faq.category}</small>
                  </div>
                ))}
              </div>
            )}

            {isAdmin && (
              <form onSubmit={handleCreateFaq} className="card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <strong>Add FAQ Item</strong>
                <input
                  type="text"
                  placeholder="Question"
                  value={faqForm.question}
                  onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                  required
                />
                <textarea
                  placeholder="Answer"
                  rows={2}
                  value={faqForm.answer}
                  onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                  required
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={faqForm.category}
                  onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                />
                <button type="submit" className="btn-primary">Create FAQ</button>
              </form>
            )}
          </div>
        )}

        {token && tab === 'tickets' && (
          <div>
            <form onSubmit={handleSubmitTicket} className="card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              <strong>Open a Support Ticket</strong>
              <input
                type="text"
                placeholder="Subject"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                required
              />
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
              >
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <textarea
                placeholder="Describe your issue..."
                rows={3}
                value={ticketForm.message}
                onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                required
              />
              <button type="submit" className="btn-primary">Submit Ticket</button>
            </form>

            {tickets.length === 0 ? (
              <p style={{ opacity: 0.7 }}>No support tickets yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {tickets.map((t) => (
                  <div key={t._id} className="card" style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>{t.subject}</strong>
                      {isAdmin ? (
                        <select
                          value={t.status}
                          onChange={(e) => handleUpdateTicketStatus(t._id, e.target.value)}
                        >
                          {TICKET_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ fontSize: '12px', opacity: 0.8 }}>{t.status}</span>
                      )}
                    </div>
                    <p style={{ margin: '6px 0', fontSize: '14px' }}>{t.message}</p>
                    {t.adminResponse && (
                      <div style={{ fontSize: '13px', opacity: 0.85 }}>
                        <strong>Admin response:</strong> {t.adminResponse}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {token && tab === 'feedback' && (
          <div>
            <form onSubmit={handleSubmitFeedback} className="card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              <strong>Send Feedback</strong>
              <div style={{ display: 'flex', gap: '8px' }}>
                <select
                  value={feedbackForm.type}
                  onChange={(e) => setFeedbackForm({ ...feedbackForm, type: e.target.value })}
                >
                  {FEEDBACK_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={feedbackForm.rating}
                  onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: e.target.value })}
                >
                  <option value="">Rating (optional)</option>
                  {[1, 2, 3, 4, 5].map((r) => (
                    <option key={r} value={r}>{r} / 5</option>
                  ))}
                </select>
              </div>
              <textarea
                placeholder="Share your suggestion, bug report, or feedback..."
                rows={3}
                value={feedbackForm.message}
                onChange={(e) => setFeedbackForm({ ...feedbackForm, message: e.target.value })}
                required
              />
              <button type="submit" className="btn-primary">Submit Feedback</button>
            </form>

            {isAdmin && feedbackList.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <strong>Feedback Triage (Admin)</strong>
                {feedbackList.map((fb) => (
                  <div key={fb._id} className="card" style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span><strong>{fb.type}</strong>{fb.rating ? ` · ${fb.rating}/5` : ''}</span>
                      <select
                        value={fb.status}
                        onChange={(e) => handleUpdateFeedbackStatus(fb._id, e.target.value)}
                      >
                        {FEEDBACK_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '14px' }}>{fb.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
