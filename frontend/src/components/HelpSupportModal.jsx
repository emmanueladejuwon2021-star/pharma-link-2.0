import React, { useEffect, useState } from 'react';
import {
  HelpCircle,
  MessageSquare,
  LifeBuoy,
  X,
  Trash2,
  ChevronDown,
  ChevronUp,
  Search,
  Star,
  Edit3,
  Plus,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import {
  fetchFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  createSupportTicket,
  fetchSupportTickets,
  updateSupportTicket,
  submitFeedback,
  fetchFeedback,
  updateFeedback
} from '../api/support';

const TICKET_CATEGORIES = ['verification', 'account', 'technical', 'content', 'other'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const FEEDBACK_TYPES = ['suggestion', 'bug', 'compliment', 'other'];
const FEEDBACK_STATUSES = ['new', 'reviewed', 'planned', 'resolved', 'dismissed', 'archived'];

function formatLabel(value) {
  return String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getTicketPillClass(status) {
  if (status === 'resolved' || status === 'closed') return 'support-pill success';
  if (status === 'in_progress') return 'support-pill info';
  return 'support-pill warn';
}

function formatShortDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function HelpSupportModal({ isOpen, onClose, token, currentUser }) {
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'moderator';
  const isWaitingUser = Boolean(
    currentUser &&
      !isAdmin &&
      currentUser.verificationStatus !== 'verified'
  );

  const [tab, setTab] = useState('faq');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // FAQ state
  const [faqs, setFaqs] = useState([]);
  const [faqCategories, setFaqCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [faqQuery, setFaqQuery] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState(null);
  const [showFaqForm, setShowFaqForm] = useState(false);
  const [editingFaqId, setEditingFaqId] = useState(null);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '', category: 'General', isPublished: true });

  // Tickets state
  const [tickets, setTickets] = useState([]);
  const [ticketFilter, setTicketFilter] = useState('all');
  const [showTicketForm, setShowTicketForm] = useState(true);
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    message: '',
    category: isWaitingUser ? 'verification' : 'other'
  });
  const [replyDrafts, setReplyDrafts] = useState({});
  const [savingTicketId, setSavingTicketId] = useState(null);

  // Feedback state
  const [feedbackList, setFeedbackList] = useState([]);
  const [feedbackFilter, setFeedbackFilter] = useState('all');
  const [feedbackForm, setFeedbackForm] = useState({ type: 'suggestion', message: '', rating: 0 });

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  async function loadFaqs(q = faqQuery, cat = activeCategory) {
    setLoading(true);
    setError('');
    try {
      const data = await fetchFaqs({
        q: q.trim(),
        category: cat && cat !== 'All' ? cat : undefined,
        all: isAdmin,
        token
      });
      const list = data.faqs || [];
      setFaqs(list);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setFaqCategories(data.categories);
      }
      if (list.length > 0 && !expandedFaqId) {
        setExpandedFaqId(list[0]._id);
      }
    } catch (err) {
      setError(err.message || 'Failed to load FAQs.');
    } finally {
      setLoading(false);
    }
  }

  async function loadTickets(status = ticketFilter) {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchSupportTickets({
        status: status !== 'all' ? status : undefined,
        token
      });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message || 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }

  async function loadFeedback(status = feedbackFilter) {
    if (!isAdmin || !token) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchFeedback({
        status: status !== 'all' ? status : undefined,
        token
      });
      setFeedbackList(data.feedback || []);
    } catch (err) {
      setError(err.message || 'Failed to load feedback.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (tab === 'faq') loadFaqs(faqQuery, activeCategory);
    if (tab === 'tickets' && token) loadTickets(ticketFilter);
    if (tab === 'feedback' && isAdmin && token) loadFeedback(feedbackFilter);
  }, [isOpen, tab, token]);

  useEffect(() => {
    if (!isOpen || tab !== 'faq') return;
    loadFaqs(faqQuery, activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    if (!isOpen || tab !== 'tickets' || !token) return;
    loadTickets(ticketFilter);
  }, [ticketFilter]);

  useEffect(() => {
    if (!isOpen || tab !== 'feedback' || !isAdmin || !token) return;
    loadFeedback(feedbackFilter);
  }, [feedbackFilter]);

  if (!isOpen) return null;

  async function handleSaveFaq(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (editingFaqId) {
        await updateFaq(editingFaqId, faqForm, { token });
        setNotice('FAQ item updated.');
      } else {
        await createFaq(faqForm, { token });
        setNotice('FAQ item created.');
      }
      setFaqForm({ question: '', answer: '', category: 'General', isPublished: true });
      setEditingFaqId(null);
      setShowFaqForm(false);
      await loadFaqs(faqQuery, activeCategory);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function startEditFaq(faq) {
    setEditingFaqId(faq._id);
    setFaqForm({
      question: faq.question || '',
      answer: faq.answer || '',
      category: faq.category || 'General',
      isPublished: faq.isPublished !== false
    });
    setShowFaqForm(true);
  }

  async function handleDeleteFaq(id) {
    setError('');
    try {
      await deleteFaq(id, { token });
      setFaqs((prev) => prev.filter((f) => f._id !== id));
      setNotice('FAQ item deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmitTicket(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await createSupportTicket(ticketForm, { token });
      setTicketForm({ subject: '', message: '', category: isWaitingUser ? 'verification' : 'other' });
      setNotice('Support ticket submitted! An admin will reply here.');
      await loadTickets(ticketFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateTicket(id, payload) {
    setError('');
    setSavingTicketId(id);
    try {
      const data = await updateSupportTicket(id, payload, { token });
      setTickets((prev) => prev.map((t) => (t._id === id ? data.ticket : t)));
      if (payload.adminResponse !== undefined) {
        setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
        setNotice('Reply sent to student.');
      } else {
        setNotice('Ticket status updated.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTicketId(null);
    }
  }

  async function handleSubmitFeedback(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const payload = {
        type: feedbackForm.type,
        message: feedbackForm.message,
        ...(feedbackForm.rating >= 1 ? { rating: Number(feedbackForm.rating) } : {})
      };
      await submitFeedback(payload, { token });
      setFeedbackForm({ type: 'suggestion', message: '', rating: 0 });
      setNotice('Thank you for your feedback!');
      if (isAdmin) await loadFeedback(feedbackFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateFeedbackStatus(id, status) {
    setError('');
    try {
      const data = await updateFeedback(id, { status }, { token });
      setFeedbackList((prev) => prev.map((f) => (f._id === id ? data.feedback : f)));
      setNotice('Feedback status updated.');
    } catch (err) {
      setError(err.message);
    }
  }

  const allCategoryChips = ['All', ...faqCategories];

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Help and Support"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content support-modal">
        <div className="support-modal-head">
          <div className="support-modal-title-wrap">
            <HelpCircle size={19} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <h3 className="support-modal-title">Help &amp; Support</h3>
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        {/* Single-row segmented tabs */}
        <div className="support-tabs" role="tablist" aria-label="Support sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'faq'}
            className={`support-tab ${tab === 'faq' ? 'active' : ''}`}
            onClick={() => setTab('faq')}
            data-testid="support-tab-faq"
          >
            <HelpCircle size={14} />
            <span>FAQs</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tickets'}
            className={`support-tab ${tab === 'tickets' ? 'active' : ''}`}
            onClick={() => setTab('tickets')}
            data-testid="support-tab-tickets"
          >
            <LifeBuoy size={14} />
            <span>Tickets</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'feedback'}
            className={`support-tab ${tab === 'feedback' ? 'active' : ''}`}
            onClick={() => setTab('feedback')}
            data-testid="support-tab-feedback"
          >
            <MessageSquare size={14} />
            <span>Feedback</span>
          </button>
        </div>

        {error && (
          <div className="alert-box error support-alert">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="alert-box success support-alert">
            <CheckCircle2 size={15} />
            <span>{notice}</span>
          </div>
        )}

        <div className="support-modal-body">
          {/* ========= TAB 1: FAQs (Public + Auth) ========= */}
          {tab === 'faq' && (
            <div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadFaqs(faqQuery, activeCategory);
                }}
                className="support-search-row"
              >
                <div className="support-search-input-wrap">
                  <Search size={14} />
                  <input
                    type="text"
                    placeholder="Search FAQs..."
                    value={faqQuery}
                    onChange={(e) => setFaqQuery(e.target.value)}
                    aria-label="Search FAQs"
                  />
                  {faqQuery && (
                    <button
                      type="button"
                      className="support-clear-btn"
                      onClick={() => {
                        setFaqQuery('');
                        loadFaqs('', activeCategory);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <button type="submit" className="btn-secondary btn-sm">Search</button>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      setEditingFaqId(null);
                      setFaqForm({ question: '', answer: '', category: 'General', isPublished: true });
                      setShowFaqForm((v) => !v);
                    }}
                  >
                    <Plus size={13} /> Add
                  </button>
                )}
              </form>

              {allCategoryChips.length > 1 && (
                <div className="support-chip-row" aria-label="Filter FAQs by category">
                  {allCategoryChips.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`support-chip ${activeCategory === cat ? 'active' : ''}`}
                      onClick={() => setActiveCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {isAdmin && showFaqForm && (
                <form onSubmit={handleSaveFaq} className="support-subcard" style={{ marginBottom: '12px' }}>
                  <strong>{editingFaqId ? 'Edit FAQ Item' : 'New FAQ Item'}</strong>
                  <input
                    type="text"
                    placeholder="Question"
                    value={faqForm.question}
                    onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                    required
                  />
                  <textarea
                    placeholder="Clear, helpful answer..."
                    rows={3}
                    value={faqForm.answer}
                    onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                    required
                  />
                  <div className="support-form-row">
                    <input
                      type="text"
                      placeholder="Category (e.g. Verification)"
                      value={faqForm.category}
                      onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                    />
                    <label className="support-checkbox-label">
                      <input
                        type="checkbox"
                        checked={faqForm.isPublished}
                        onChange={(e) => setFaqForm({ ...faqForm, isPublished: e.target.checked })}
                      />
                      Published
                    </label>
                  </div>
                  <div className="support-form-actions">
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setShowFaqForm(false);
                        setEditingFaqId(null);
                      }}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn-primary btn-sm" disabled={submitting}>
                      {submitting ? 'Saving...' : editingFaqId ? 'Save Changes' : 'Create FAQ'}
                    </button>
                  </div>
                </form>
              )}

              {loading ? (
                <div className="support-empty">
                  <Loader2 size={18} className="admin-spin" /> Loading FAQs...
                </div>
              ) : faqs.length === 0 ? (
                <div className="support-empty">No FAQ items match your search.</div>
              ) : (
                <div className="support-faq-list">
                  {faqs.map((faq) => {
                    const isOpenItem = expandedFaqId === faq._id;
                    return (
                      <div key={faq._id} className={`support-faq-item ${isOpenItem ? 'open' : ''}`}>
                        <button
                          type="button"
                          className="support-faq-trigger"
                          onClick={() => setExpandedFaqId(isOpenItem ? null : faq._id)}
                          aria-expanded={isOpenItem}
                        >
                          <span className="support-faq-q">
                            {faq.question}
                            {faq.isPublished === false && <span className="support-pill warn" style={{ marginLeft: '6px' }}>Draft</span>}
                          </span>
                          {isOpenItem ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                        {isOpenItem && (
                          <div className="support-faq-answer">
                            <p>{faq.answer}</p>
                            <div className="support-faq-footer">
                              <span className="support-pill">{faq.category || 'General'}</span>
                              {isAdmin && (
                                <div className="support-inline-actions">
                                  <button type="button" className="btn-secondary btn-sm" onClick={() => startEditFaq(faq)}>
                                    <Edit3 size={12} /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary btn-sm btn-danger-outline"
                                    onClick={() => handleDeleteFaq(faq._id)}
                                    aria-label="Delete FAQ"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {token && (
                <div className="support-cta-row">
                  <span>Still need help?</span>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setTicketForm((prev) => ({
                        ...prev,
                        category: isWaitingUser ? 'verification' : prev.category
                      }));
                      setTab('tickets');
                    }}
                  >
                    <LifeBuoy size={13} /> Open a Support Ticket
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========= TAB 2: Tickets ========= */}
          {tab === 'tickets' && (
            !token ? (
              <div className="support-empty">Please sign in to open or view your support tickets.</div>
            ) : (
              <div>
                <div className="support-subhead">
                  <strong>{isAdmin ? 'Support Tickets Queue' : 'Your Support Tickets'}</strong>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setShowTicketForm((v) => !v)}
                  >
                    {showTicketForm ? 'Hide Form' : 'New Ticket'}
                  </button>
                </div>

                {showTicketForm && (
                  <form onSubmit={handleSubmitTicket} className="support-subcard" style={{ marginBottom: '12px' }}>
                    <div className="support-form-row">
                      <input
                        type="text"
                        placeholder="Short subject (e.g. Verification document issue)"
                        value={ticketForm.subject}
                        maxLength={140}
                        onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                        required
                      />
                      <select
                        value={ticketForm.category}
                        onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                        aria-label="Ticket category"
                      >
                        {TICKET_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{formatLabel(c)}</option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      placeholder="Describe your issue clearly..."
                      rows={3}
                      maxLength={2000}
                      value={ticketForm.message}
                      onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                      required
                    />
                    <div className="support-form-actions">
                      <span className="support-char-count">{ticketForm.message.length}/2000</span>
                      <button type="submit" className="btn-primary btn-sm" disabled={submitting}>
                        <Send size={12} /> {submitting ? 'Submitting...' : 'Submit Ticket'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="support-chip-row">
                  {['all', ...TICKET_STATUSES].map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`support-chip ${ticketFilter === s ? 'active' : ''}`}
                      onClick={() => setTicketFilter(s)}
                    >
                      {formatLabel(s)}
                    </button>
                  ))}
                </div>

                {loading ? (
                  <div className="support-empty">
                    <Loader2 size={18} className="admin-spin" /> Loading tickets...
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="support-empty">No support tickets found.</div>
                ) : (
                  <div className="support-card-list">
                    {tickets.map((t) => (
                      <div key={t._id} className="support-subcard">
                        <div className="support-card-top">
                          <div>
                            <strong className="support-card-title">{t.subject}</strong>
                            <div className="support-card-meta">
                              <span className="support-pill">{formatLabel(t.category)}</span>
                              {isAdmin && t.user?.fullName && (
                                <span>{t.user.fullName}{t.user.matricNumber ? ` (${t.user.matricNumber})` : ''}</span>
                              )}
                              <span>{formatShortDate(t.createdAt)}</span>
                            </div>
                          </div>
                          {isAdmin ? (
                            <select
                              value={t.status}
                              disabled={savingTicketId === t._id}
                              onChange={(e) => handleUpdateTicket(t._id, { status: e.target.value })}
                              aria-label={`Status for ${t.subject}`}
                              className="support-inline-select"
                            >
                              {TICKET_STATUSES.map((s) => (
                                <option key={s} value={s}>{formatLabel(s)}</option>
                              ))}
                            </select>
                          ) : (
                            <span className={getTicketPillClass(t.status)}>{formatLabel(t.status)}</span>
                          )}
                        </div>
                        <p className="support-card-body">{t.message}</p>
                        {t.adminResponse && (
                          <div className="support-admin-reply">
                            <strong>Admin reply:</strong> {t.adminResponse}
                          </div>
                        )}
                        {isAdmin && (
                          <div className="support-reply-row">
                            <input
                              type="text"
                              placeholder="Write a reply to the student..."
                              value={replyDrafts[t._id] ?? ''}
                              onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t._id]: e.target.value }))}
                            />
                            <button
                              type="button"
                              className="btn-primary btn-sm"
                              disabled={savingTicketId === t._id || !(replyDrafts[t._id] || '').trim()}
                              onClick={() => handleUpdateTicket(t._id, { adminResponse: replyDrafts[t._id] })}
                            >
                              <Send size={12} /> Reply
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {/* ========= TAB 3: Feedback ========= */}
          {tab === 'feedback' && (
            !token ? (
              <div className="support-empty">Please sign in to send feedback to the BD-Pharm team.</div>
            ) : (
              <div>
                <form onSubmit={handleSubmitFeedback} className="support-subcard" style={{ marginBottom: '12px' }}>
                  <strong>Share Feedback</strong>
                  <div className="support-form-row">
                    <select
                      value={feedbackForm.type}
                      onChange={(e) => setFeedbackForm({ ...feedbackForm, type: e.target.value })}
                      aria-label="Feedback type"
                    >
                      {FEEDBACK_TYPES.map((t) => (
                        <option key={t} value={t}>{formatLabel(t)}</option>
                      ))}
                    </select>
                    <div className="support-star-picker" role="group" aria-label="Rate your experience">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          className={`support-star-btn ${feedbackForm.rating >= star ? 'filled' : ''}`}
                          onClick={() =>
                            setFeedbackForm((prev) => ({ ...prev, rating: prev.rating === star ? 0 : star }))
                          }
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                        >
                          <Star size={16} fill={feedbackForm.rating >= star ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    placeholder="Tell us what you love, what feels buggy, or what we should build next..."
                    rows={3}
                    maxLength={2000}
                    value={feedbackForm.message}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, message: e.target.value })}
                    required
                  />
                  <div className="support-form-actions">
                    <span className="support-char-count">{feedbackForm.message.length}/2000</span>
                    <button type="submit" className="btn-primary btn-sm" disabled={submitting}>
                      <Send size={12} /> {submitting ? 'Sending...' : 'Send Feedback'}
                    </button>
                  </div>
                </form>

                {isAdmin && (
                  <div>
                    <div className="support-subhead">
                      <strong>Feedback Inbox (Admin)</strong>
                    </div>
                    <div className="support-chip-row">
                      {['all', ...FEEDBACK_STATUSES].map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`support-chip ${feedbackFilter === s ? 'active' : ''}`}
                          onClick={() => setFeedbackFilter(s)}
                        >
                          {formatLabel(s)}
                        </button>
                      ))}
                    </div>
                    {loading ? (
                      <div className="support-empty">
                        <Loader2 size={18} className="admin-spin" /> Loading feedback...
                      </div>
                    ) : feedbackList.length === 0 ? (
                      <div className="support-empty">No feedback entries found.</div>
                    ) : (
                      <div className="support-card-list">
                        {feedbackList.map((fb) => (
                          <div key={fb._id} className="support-subcard">
                            <div className="support-card-top">
                              <div className="support-card-meta">
                                <span className="support-pill info">{formatLabel(fb.type)}</span>
                                {fb.rating ? (
                                  <span className="support-rating-inline" aria-label={`${fb.rating} out of 5 stars`}>
                                    {'★'.repeat(fb.rating)}{'☆'.repeat(5 - fb.rating)}
                                  </span>
                                ) : null}
                                {fb.user?.fullName && <span>{fb.user.fullName}</span>}
                                <span>{formatShortDate(fb.createdAt)}</span>
                              </div>
                              <select
                                value={fb.status}
                                onChange={(e) => handleUpdateFeedbackStatus(fb._id, e.target.value)}
                                aria-label="Feedback status"
                                className="support-inline-select"
                              >
                                {FEEDBACK_STATUSES.map((s) => (
                                  <option key={s} value={s}>{formatLabel(s)}</option>
                                ))}
                              </select>
                            </div>
                            <p className="support-card-body">{fb.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
