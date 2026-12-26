import React, { useState, useEffect } from 'react';
import {
  Bell,
  Check,
  X,
  Heart,
  MessageSquare,
  UserPlus,
  Download,
  Megaphone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Share2,
  Trash2
} from 'lucide-react';
import {
  fetchNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications
} from '../api/notifications';
import { SkeletonList, EmptyState } from './ui/StatePrimitives';

export default function NotificationsModal({
  isOpen,
  onClose,
  token,
  onNotificationCountChange,
  onSelectPost = null,
  onSelectMaterial = null,
  onSelectAnnouncement = null,
  onSelectPeer = null
}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      loadNotifications({ targetPage: 1, append: false, filterUnread: unreadOnly });
    }
  }, [isOpen, unreadOnly]);

  function updateCount(n) {
    setUnreadCount(n);
    if (onNotificationCountChange) onNotificationCountChange(n);
  }

  async function loadNotifications({ targetPage = 1, append = false, filterUnread = unreadOnly } = {}) {
    try {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');
      const data = await fetchNotifications({
        page: targetPage,
        limit: 20,
        unreadOnly: filterUnread,
        token
      });
      const incoming = data.notifications || [];
      setNotifications((prev) => {
        if (!append) return incoming;
        const seen = new Set(prev.map((n) => n._id));
        return [...prev, ...incoming.filter((n) => !seen.has(n._id))];
      });
      setPage(data.pagination?.page || targetPage);
      setTotalPages(data.pagination?.pages || 1);
      updateCount(data.unreadCount || 0);
    } catch (err) {
      if (!append) setNotifications([]);
      setError(err.message || 'Failed to load notifications');
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }

  async function handleMarkRead(id) {
    try {
      setActionError('');
      const data = await markNotificationAsRead(id, { token });
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      updateCount(data.unreadCount || 0);
    } catch (err) {
      setActionError(err.message || 'Failed to mark notification as read');
    }
  }

  async function handleMarkAllRead() {
    try {
      setActionError('');
      await markAllNotificationsAsRead({ token });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      updateCount(0);
    } catch (err) {
      setActionError(err.message || 'Failed to mark all as read');
    }
  }

  async function handleDeleteOne(e, id) {
    e.stopPropagation();
    try {
      setActionError('');
      const data = await deleteNotification(id, { token });
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      updateCount(typeof data.unreadCount === 'number' ? data.unreadCount : unreadCount);
    } catch (err) {
      setActionError(err.message || 'Failed to delete notification');
    }
  }

  async function handleClearAll() {
    try {
      setActionError('');
      await clearAllNotifications({ token });
      setNotifications([]);
      updateCount(0);
    } catch (err) {
      setActionError(err.message || 'Failed to clear notifications');
    }
  }

  function getNotificationIcon(type) {
    switch (type) {
      case 'like':
        return <Heart size={14} color="#ef4444" />;
      case 'comment':
      case 'reply':
        return <MessageSquare size={14} color="#047857" />;
      case 'relink':
        return <Share2 size={14} color="#10b981" />;
      case 'follow':
        return <UserPlus size={14} color="#0284c7" />;
      case 'material_download':
        return <Download size={14} color="#f59e0b" />;
      case 'announcement':
      case 'pans_broadcast':
        return <Megaphone size={14} color="#7e22ce" />;
      case 'verification_approved':
        return <CheckCircle2 size={14} color="#10b981" />;
      case 'verification_rejected':
        return <AlertCircle size={14} color="#ef4444" />;
      default:
        return <Bell size={14} color="#64748b" />;
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="notifications-modal-backdrop"
    >
      <div className="modal-container notifications-modal-container" data-testid="notifications-modal">
        {/* Header */}
        <div className="modal-header">
          <div className="modal-title">
            <Bell size={16} color="var(--primary, #047857)" />
            <span>Activity Notifications</span>
            {unreadCount > 0 && (
              <span
                data-testid="notifications-unread-count"
                style={{
                  background: 'var(--danger, #ef4444)',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  borderRadius: '999px',
                  padding: '1px 6px',
                  marginLeft: '4px'
                }}
              >
                {unreadCount}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                data-testid="mark-all-read-btn"
                style={{
                  fontSize: '11px',
                  color: 'var(--primary, #047857)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <Check size={13} /> Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                onClick={handleClearAll}
                data-testid="clear-all-notifications-btn"
                style={{
                  fontSize: '11px',
                  color: 'var(--danger)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none'
                }}
              >
                <Trash2 size={12} /> Clear
              </button>
            )}
            <button
              onClick={onClose}
              className="btn-icon-close"
              data-testid="close-notifications-btn"
              aria-label="Close notifications"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filter strip */}
        <div style={{ display: 'flex', gap: '6px', padding: '8px 16px 0 16px' }}>
          <button
            type="button"
            onClick={() => setUnreadOnly(false)}
            className={!unreadOnly ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '4px 10px', fontSize: '11px' }}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setUnreadOnly(true)}
            className={unreadOnly ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '4px 10px', fontSize: '11px' }}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* List */}
        <div className="notif-list">
          {loading && (
            <div style={{ padding: '12px' }}>
              <SkeletonList count={3} lines={1} withAvatar testId="notifications-loading" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              style={{ textAlign: 'center', padding: '28px 16px', fontSize: '12px', color: 'var(--danger)' }}
              data-testid="notifications-error"
            >
              <p>{error}</p>
              <button onClick={() => loadNotifications()} data-testid="notifications-retry-btn" className="btn-secondary" style={{ marginTop: '8px', padding: '5px 12px', fontSize: '12px' }}>
                Retry
              </button>
            </div>
          )}

          {actionError && (
            <div role="alert" data-testid="notifications-action-error" style={{ fontSize: '11px', color: 'var(--danger)', padding: '6px 12px' }}>
              {actionError}
            </div>
          )}

          {!loading && !error && notifications.length === 0 && (
            <div style={{ padding: '16px' }}>
              <EmptyState
                testId="notifications-empty"
                icon={<Bell size={18} />}
                title={unreadOnly ? 'No unread notifications' : "You're all caught up!"}
                description={unreadOnly ? 'Switch to All to review earlier activity.' : 'Likes, comments, announcements, and Vault activity will appear here.'}
                action={
                  unreadOnly ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ marginTop: '4px', padding: '5px 12px', fontSize: '12px' }}
                      onClick={() => setUnreadOnly(false)}
                    >
                      View all notifications
                    </button>
                  ) : null
                }
              />
            </div>
          )}

          {!loading && !error &&
            notifications.map((notif) => {
              const handleNotificationClick = () => {
                if (!notif.isRead) handleMarkRead(notif._id);
                const postId = notif.post && typeof notif.post === 'object' ? notif.post._id : notif.post;
                if (postId && onSelectPost) {
                  onSelectPost(postId);
                  onClose();
                  return;
                }
                if (notif.material && onSelectMaterial) {
                  onSelectMaterial(notif.material);
                  onClose();
                  return;
                }
                if ((notif.announcement || notif.type === 'announcement' || notif.type === 'pans_broadcast') && onSelectAnnouncement) {
                  onSelectAnnouncement(notif.announcement);
                  onClose();
                  return;
                }
                if (notif.type === 'follow' && notif.sender && onSelectPeer) {
                  onSelectPeer(notif.sender);
                  onClose();
                }
              };
              return (
              <div
                key={notif._id}
                onClick={handleNotificationClick}
                className={`notif-item ${!notif.isRead ? 'unread' : ''}`}
                style={{ cursor: 'pointer' }}
                data-testid={`notification-item-${notif._id}`}
              >
                <div className="notif-icon-badge">
                  {getNotificationIcon(notif.type)}
                </div>
                <div className="notif-content">
                  <p className="notif-message" data-testid={`notification-msg-${notif._id}`}>
                    {notif.message}
                  </p>
                  <span className="notif-time">
                    {new Date(notif.createdAt).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric'
                    })}{' '}
                    &bull;{' '}
                    {new Date(notif.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
                {!notif.isRead && <span className="unread-indicator-dot" />}
                <button
                  type="button"
                  onClick={(e) => handleDeleteOne(e, notif._id)}
                  aria-label="Delete notification"
                  title="Delete notification"
                  data-testid={`delete-notification-btn-${notif._id}`}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
              );
            })}
          {!loading && !error && page < totalPages && (
            <div style={{ padding: '10px', textAlign: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={loadingMore}
                onClick={() => loadNotifications({ targetPage: page + 1, append: true })}
                style={{ fontSize: '12px', padding: '6px 14px' }}
              >
                {loadingMore ? 'Loading...' : 'Load older notifications'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
