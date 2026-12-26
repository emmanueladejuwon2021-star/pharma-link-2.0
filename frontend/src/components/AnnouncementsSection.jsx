import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  Pin,
  Plus,
  X,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  Search
} from 'lucide-react';
import {
  fetchAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  togglePinAnnouncement
} from '../api/announcements';
import { SkeletonList, EmptyState } from './ui/StatePrimitives';

const CATEGORIES = [
  'All',
  'General',
  'Academic',
  'Elections',
  'Events',
  'Dues & Welfare',
  'Emergency'
];

const LEVEL_FILTERS = ['All Levels', '200L', '300L', '400L', '500L'];

const LONG_BODY_THRESHOLD = 220;

function formatShortDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export default function AnnouncementsSection({ user, token }) {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [levelFilter, setLevelFilter] = useState('All Levels');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState('normal');
  const [targetLevel, setTargetLevel] = useState('All Levels');

  const isVerified = user?.verificationStatus === 'verified';
  const isAuthorizedPublisher =
    user?.role === 'pans_exec' || user?.role === 'level_rep' || user?.role === 'admin';

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    loadAnnouncements();
  }, [selectedCategory, levelFilter, debouncedSearch, token]);

  useEffect(() => {
    if (!successMsg) return;
    const timer = setTimeout(() => setSuccessMsg(''), 3500);
    return () => clearTimeout(timer);
  }, [successMsg]);

  useEffect(() => {
    if (!showCreateModal) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
        setFormError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCreateModal]);

  async function loadAnnouncements() {
    try {
      setLoading(true);
      setError('');
      if (!token) {
        setAnnouncements([]);
        return;
      }
      const filters = {};
      if (selectedCategory !== 'All') filters.category = selectedCategory;
      if (levelFilter !== 'All Levels') filters.level = levelFilter;
      if (debouncedSearch) filters.q = debouncedSearch;
      const data = await fetchAnnouncements({ ...filters, token });
      setAnnouncements(data.announcements || []);
    } catch (err) {
      setAnnouncements([]);
      setError(err.message || 'Unable to load announcements right now.');
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setContent('');
    setCategory('General');
    setPriority('normal');
    setTargetLevel('All Levels');
    setFormError('');
  }

  function openEditModal(item) {
    setEditingId(item._id);
    setTitle(item.title || '');
    setContent(item.content || '');
    setCategory(item.category || 'General');
    setPriority(item.priority || 'normal');
    setTargetLevel(item.targetLevels?.[0] || 'All Levels');
    setFormError('');
    setShowCreateModal(true);
  }

  async function handleDelete(id) {
    try {
      setError('');
      await deleteAnnouncement(id, { token });
      setAnnouncements((prev) => prev.filter((a) => a._id !== id));
      setSuccessMsg('Announcement deleted.');
    } catch (err) {
      setError(err.message || 'Failed to delete announcement.');
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) {
      setFormError('Title and announcement content are required.');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');
      setError('');
      if (editingId) {
        await updateAnnouncement(
          editingId,
          {
            title: trimmedTitle,
            content: trimmedContent,
            category,
            priority
          },
          { token }
        );
        setSuccessMsg('Announcement updated.');
      } else {
        await createAnnouncement(
          {
            title: trimmedTitle,
            content: trimmedContent,
            category,
            priority,
            targetLevels: [targetLevel]
          },
          { token }
        );
        setSuccessMsg('Announcement published.');
      }
      setShowCreateModal(false);
      resetForm();
      loadAnnouncements();
    } catch (err) {
      setFormError(err.message || 'Failed to save announcement.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTogglePin(id) {
    try {
      setError('');
      await togglePinAnnouncement(id, { token });
      loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Failed to update pin status.');
    }
  }

  function toggleExpand(id) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const orderedAnnouncements = useMemo(() => {
    const pinned = announcements.filter((item) => item.isPinned);
    const regular = announcements.filter((item) => !item.isPinned);
    return [...pinned, ...regular];
  }, [announcements]);

  function renderAnnouncementRow(item) {
    const bodyText = item.content || '';
    const isLong = bodyText.length > LONG_BODY_THRESHOLD;
    const isExpanded = Boolean(expandedIds[item._id]);
    const displayBody = isLong && !isExpanded ? `${bodyText.slice(0, LONG_BODY_THRESHOLD).trimEnd()}…` : bodyText;
    const isUrgent = item.priority === 'urgent' || item.priority === 'critical';

    return (
      <article
        key={item._id}
        className={`announcement-card ${item.isPinned ? 'pinned' : ''} ${isUrgent ? `priority-${item.priority}` : ''}`}
        data-testid={`announcement-card-${item._id}`}
      >
        <div className="announcement-badges-row">
          <div className="pans-meta-inline">
            {item.isPinned && (
              <span className="badge-pinned" data-testid={`pinned-badge-${item._id}`}>
                <Pin size={10} /> PINNED
              </span>
            )}
            {item.priority === 'critical' && (
              <span className="badge-priority-critical">Critical</span>
            )}
            {item.priority === 'urgent' && (
              <span className="badge-priority-urgent">Urgent</span>
            )}
            <span className="pans-meta-cat">{item.category}</span>
            <span aria-hidden="true">·</span>
            <span>{item.targetLevels?.join(', ') || 'All Levels'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatShortDate(item.createdAt)}</span>
          </div>

          {isAuthorizedPublisher && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              {(user?.role === 'admin' || String(item.author?._id || item.author) === String(user?._id)) && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="btn-icon-close"
                    title="Edit notice"
                    aria-label="Edit notice"
                    data-testid={`edit-announcement-btn-${item._id}`}
                  >
                    <Edit3 size={13} color="var(--text-muted)" />
                  </button>
                  {confirmDeleteId === item._id ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          handleDelete(item._id);
                          setConfirmDeleteId(null);
                        }}
                        className="btn-danger"
                        style={{ padding: '2px 7px', fontSize: '10.5px' }}
                        data-testid={`confirm-delete-announcement-btn-${item._id}`}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="btn-secondary"
                        style={{ padding: '2px 6px', fontSize: '10.5px' }}
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item._id)}
                      className="btn-icon-close"
                      title="Delete notice"
                      aria-label="Delete notice"
                      data-testid={`delete-announcement-btn-${item._id}`}
                    >
                      <Trash2 size={13} color="#dc2626" />
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => handleTogglePin(item._id)}
                className="btn-icon-close"
                title={item.isPinned ? 'Unpin notice' : 'Pin notice'}
                aria-label={item.isPinned ? 'Unpin notice' : 'Pin notice'}
                data-testid={`pin-announcement-btn-${item._id}`}
              >
                <Pin
                  size={13}
                  color={item.isPinned ? 'var(--accent)' : 'var(--text-muted)'}
                  fill={item.isPinned ? 'var(--accent)' : 'none'}
                />
              </button>
            </div>
          )}
        </div>

        <h3 className="pans-circular-title">{item.title}</h3>
        <p className="pans-circular-body">{displayBody}</p>

        <div className="pans-circular-footer">
          <span>
            {item.author?.fullName || 'PANS Executive'}
            {item.officialRole ? ` · ${item.officialRole}` : ''}
          </span>
          {isLong && (
            <button
              type="button"
              onClick={() => toggleExpand(item._id)}
              className="pans-read-more-btn"
            >
              {isExpanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="pans-shell" data-testid="announcements-section">
      {/* Clean, Flat Header */}
      <div className="pans-banner" data-testid="pans-announcements-banner">
        <div style={{ minWidth: 0 }}>
          <h2 className="pans-banner-title">
            <Megaphone size={17} color="var(--primary)" />
            <span>Official PANS Announcements</span>
          </h2>
          <p className="pans-banner-sub">
            Faculty notices and executive circulars
          </p>
        </div>
        {isAuthorizedPublisher && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowCreateModal(true);
            }}
            data-testid="create-announcement-btn"
            className="btn-primary"
            style={{ padding: '7px 12px', fontSize: '12px' }}
          >
            <Plus size={14} /> Publish Notice
          </button>
        )}
      </div>

      {/* Quiet single-line verification note */}
      {!isVerified && (
        <div className="pans-verify-note" data-testid="unverified-announcements-notice">
          <ShieldCheck size={14} style={{ flexShrink: 0 }} />
          <span>
            <strong>Student Verification Notice:</strong> Account status is{' '}
            <strong>{user?.verificationStatus?.toUpperCase() || 'UNVERIFIED'}</strong> — verify your student ID for level-targeted notices.
          </span>
        </div>
      )}

      {/* Lightweight Underline Category Tabs */}
      <div
        className="category-pills-bar"
        role="tablist"
        aria-label="Announcement categories"
        data-testid="announcements-categories-bar"
      >
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat}
            onClick={() => setSelectedCategory(cat)}
            className={`category-pill ${selectedCategory === cat ? 'active' : ''}`}
            data-testid={`announcement-category-${cat}`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Search & Target Level Filter */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '160px' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            placeholder="Search announcements..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="announcements-search-input"
            aria-label="Search announcements"
            style={{
              width: '100%',
              padding: '6px 10px 6px 28px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--input-bg, var(--surface))',
              color: 'var(--text-main)',
              fontSize: '12.5px'
            }}
          />
        </div>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          data-testid="announcements-level-filter"
          aria-label="Filter announcements by level"
          style={{
            padding: '6px 10px',
            borderRadius: '8px',
            border: '1px solid var(--border)',
            background: 'var(--input-bg, var(--surface))',
            color: 'var(--text-main)',
            fontSize: '12.5px'
          }}
        >
          {LEVEL_FILTERS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
        {(searchQuery || levelFilter !== 'All Levels') && (
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '5px 10px', fontSize: '11.5px' }}
            onClick={() => {
              setSearchQuery('');
              setDebouncedSearch('');
              setLevelFilter('All Levels');
            }}
          >
            Clear
          </button>
        )}
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="alert-box success" style={{ marginBottom: 0, justifyContent: 'space-between' }} data-testid="announcements-success">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg('')} aria-label="Dismiss" className="btn-icon-close">
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="alert-box error" style={{ marginBottom: 0, justifyContent: 'space-between' }} data-testid="announcements-error">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss" className="btn-icon-close">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Single Clean Bulletin List */}
      {loading ? (
        <SkeletonList count={3} lines={2} testId="announcements-loading" />
      ) : orderedAnnouncements.length === 0 ? (
        <EmptyState
          testId="announcements-empty"
          icon={<Megaphone size={18} />}
          title="No announcements found"
          description={
            searchQuery || levelFilter !== 'All Levels' || selectedCategory !== 'All'
              ? 'No notices match your current search or filters.'
              : 'Official PANS circulars and faculty notices will appear here.'
          }
          action={
            searchQuery || levelFilter !== 'All Levels' || selectedCategory !== 'All' ? (
              <button
                type="button"
                className="btn-secondary"
                style={{ marginTop: '4px', padding: '5px 12px', fontSize: '12px' }}
                onClick={() => {
                  setSelectedCategory('All');
                  setLevelFilter('All Levels');
                  setSearchQuery('');
                  setDebouncedSearch('');
                }}
              >
                Reset filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="pans-stream">
          {orderedAnnouncements.map(renderAnnouncementRow)}
        </div>
      )}

      {/* Create Announcement Modal */}
      {showCreateModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCreateModal(false);
              setFormError('');
            }
          }}
        >
          <div className="modal-container" data-testid="create-announcement-modal">
            <div className="modal-header">
              <div className="modal-title">
                <Megaphone size={16} color="var(--primary)" />
                <span>{editingId ? 'Edit Official Announcement' : 'Publish Official Announcement'}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setFormError('');
                }}
                className="btn-icon-close"
                aria-label="Close modal"
                data-testid="close-announcement-modal-btn"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {formError && (
                <div className="alert-box error" style={{ marginBottom: 0, fontSize: '12px' }}>
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="form-group">
                <label>Notice Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Mandatory Faculty General Meeting"
                  data-testid="announcement-title-input"
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label>Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    data-testid="announcement-category-select"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group flex-1">
                  <label>Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    data-testid="announcement-priority-select"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div className="form-group flex-1">
                  <label>Target Audience</label>
                  <select
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(e.target.value)}
                    data-testid="announcement-target-select"
                  >
                    <option value="All Levels">All Levels</option>
                    <option value="200L">200L Only</option>
                    <option value="300L">300L Only</option>
                    <option value="400L">400L Only</option>
                    <option value="500L">500L Only</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Announcement Content</label>
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Full text of the circular, resolution, or official announcement..."
                  style={{
                    padding: '8px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    background: 'var(--input-bg)',
                    color: 'var(--text-main)',
                    fontSize: '13px',
                    lineHeight: 1.45,
                    resize: 'vertical'
                  }}
                  data-testid="announcement-content-input"
                />
              </div>

              <div className="modal-footer" style={{ margin: '6px -18px -16px -18px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setFormError('');
                  }}
                  className="btn-secondary"
                  data-testid="cancel-announcement-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary"
                  data-testid="submit-announcement-btn"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  Publish Notice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
