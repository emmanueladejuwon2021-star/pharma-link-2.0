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
  Share2
} from 'lucide-react';
import {
  fetchNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from '../api/notifications';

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

  useEffect(() => {
    if (isOpen) {
      loadNotifications();
    }
  }, [isOpen]);

  function updateCount(n) {
    setUnreadCount(n);
    if (onNotificationCountChange) onNotificationCountChange(n);
  }

  async function loadNotifications() {
    try {
      setLoading(true);
      setError('');
      const data = await fetchNotifications({ token });
      setNotifications(data.notifications || []);
      updateCount(data.unreadCount || 0);
    } catch (err) {
      setNotifications([]);
      setError(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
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

        {/* List */}
        <div className="notif-list">
          {loading && (
            <div
              style={{ textAlign: 'center', padding: '28px 0', fontSize: '12px', color: 'var(--text-muted)' }}
              data-testid="notifications-loading"
            >
              <Loader2
                size={18}
                className="animate-spin"
                style={{ animation: 'spin 1s linear infinite', margin: '0 auto 8px auto', display: 'block' }}
              />
              Loading notifications...
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              style={{ textAlign: 'center', padding: '28px 16px', fontSize: '12px', color: 'var(--danger, #ef4444)' }}
              data-testid="notifications-error"
            >
              <p>{error}</p>
              <button onClick={loadNotifications} data-testid="notifications-retry-btn" style={{ marginTop: '8px', fontWeight: 600, cursor: 'pointer' }}>
                Retry
              </button>
            </div>
          )}

          {actionError && (
            <div role="alert" data-testid="notifications-action-error" style={{ fontSize: '11px', color: 'var(--danger, #ef4444)', padding: '6px 12px' }}>
              {actionError}
            </div>
          )}

          {!loading && !error && notifications.length === 0 && (
            <div
              style={{ textAlign: 'center', padding: '36px 16px', fontSize: '12px', color: 'var(--text-muted)' }}
              data-testid="notifications-empty"
            >
              <Bell size={24} color="var(--text-muted)" style={{ margin: '0 auto 8px auto', display: 'block', opacity: 0.6 }} />
              You're all caught up! No notifications yet.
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
              </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
