import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  UserPlus,
  UserCheck,
  MessageCircle,
  Mail,
  Hash,
  Calendar,
  Eye,
  Heart,
  MessageSquare,
  ExternalLink,
  Loader2,
  Lock
} from 'lucide-react';
import { getUserProfile, toggleFollowUser, fetchUserPosts } from '../api/profile';

function formatJoinDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function formatLastSeen(val, isOnline) {
  if (isOnline) return 'Online now';
  if (!val) return '';
  const ms = new Date(val).getTime();
  if (Number.isNaN(ms)) return '';
  const mins = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (mins < 60) return `Active ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Active ${hrs}h ago`;
  return `Active ${Math.floor(hrs / 24)}d ago`;
}

export default function PeerProfileModal({
  peer,
  currentUser,
  token,
  onClose,
  onOpenChat,
  onOpenPost
}) {
  const peerId = peer?._id || peer?.id;
  const [profile, setProfile] = useState(peer || null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'media'
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!peerId) return;
    setProfile(peer);
    setActiveTab('posts');
    setError('');
    setLoadingProfile(true);
    getUserProfile(token, peerId)
      .then((data) => {
        if (data?.profile) setProfile(data.profile);
      })
      .catch(() => {
        // Keep passed peer preview if request fails
      })
      .finally(() => setLoadingProfile(false));
  }, [peerId, token]);

  useEffect(() => {
    if (!peerId || !token) return;
    setLoadingPosts(true);
    fetchUserPosts(token, peerId, { mediaOnly: activeTab === 'media', limit: 20 })
      .then((data) => {
        setPosts(data.posts || []);
      })
      .catch((err) => {
        setError(err.message || 'Could not load posts.');
      })
      .finally(() => setLoadingPosts(false));
  }, [peerId, activeTab, token]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!peer) return null;

  const isMe = currentUser?._id && String(currentUser._id) === String(peerId);
  const displayName = profile?.fullName || 'Pharmacy Student';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || 'S';

  const handleFollowToggle = async () => {
    if (followBusy || isMe || !peerId) return;
    setFollowBusy(true);
    try {
      const data = await toggleFollowUser(token, peerId);
      setProfile((prev) => ({
        ...prev,
        isFollowing: Boolean(data.following ?? data.isFollowing ?? !prev?.isFollowing),
        followersCount: data.followersCount ?? prev?.followersCount ?? 0
      }));
    } catch (err) {
      setError(err.message || 'Could not update follow status.');
    } finally {
      setFollowBusy(false);
    }
  };

  const socialLinks = profile?.socialLinks || {};
  const hasSocials = Boolean(socialLinks.twitter || socialLinks.linkedin || socialLinks.github);
  const dmBlocked = profile?.allowDMs === 'nobody';
  const presenceLabel = formatLastSeen(profile?.lastActiveAt, profile?.isOnline);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} profile`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content x-profile-modal" data-testid="peer-profile-modal">
        {/* Banner Header */}
        <div className="x-profile-banner">
          <button type="button" className="x-profile-close-btn" onClick={onClose} aria-label="Close profile">
            <X size={18} />
          </button>
        </div>

        <div className="x-profile-body">
          {/* Avatar + Action Buttons */}
          <div className="x-profile-avatar-row">
            <div className="x-profile-avatar-wrap">
              {profile?.avatar ? (
                <img src={profile.avatar} alt={displayName} className="x-profile-avatar-img" />
              ) : (
                <div className="x-profile-avatar-fallback">{initials}</div>
              )}
              {profile?.isOnline && <span className="x-online-dot" title="Online now" />}
            </div>

            {!isMe && (
              <div className="x-profile-actions">
                {onOpenChat && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={dmBlocked}
                    title={dmBlocked ? 'User has turned off direct messages' : `Message ${displayName}`}
                    onClick={() => {
                      onOpenChat(profile);
                      onClose();
                    }}
                    data-testid="peer-message-btn"
                  >
                    {dmBlocked ? <Lock size={14} /> : <MessageCircle size={14} />}
                    <span>Message</span>
                  </button>
                )}
                <button
                  type="button"
                  className={profile?.isFollowing ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                  onClick={handleFollowToggle}
                  disabled={followBusy}
                  data-testid="peer-follow-btn"
                >
                  {profile?.isFollowing ? <UserCheck size={14} /> : <UserPlus size={14} />}
                  <span>{profile?.isFollowing ? 'Following' : 'Follow'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Identity */}
          <div className="x-profile-identity">
            <div className="x-profile-name-row">
              <h2 className="x-profile-name">{displayName}</h2>
              {profile?.verificationStatus === 'verified' && (
                <CheckCircle2 size={17} color="var(--success, #16a34a)" title="Verified UNILAG Pharmacy Student" />
              )}
              {profile?.isSuperAdmin ? (
                <span className="admin-pill info">Super Admin</span>
              ) : profile?.role && profile.role !== 'student' ? (
                <span className="admin-pill info" style={{ textTransform: 'capitalize' }}>
                  {profile.role.replace('_', ' ')}
                </span>
              ) : null}
            </div>
            <div className="x-profile-handle">
              {profile?.level || 'Pharmacy'}
              {profile?.department ? ` · ${profile.department}` : ''}
              {presenceLabel && (
                <>
                  {' · '}
                  <span style={{ color: profile?.isOnline ? 'var(--success, #16a34a)' : 'var(--text-muted)' }}>
                    {presenceLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Bio */}
          {profile?.bio ? (
            <p className="x-profile-bio">{profile.bio}</p>
          ) : loadingProfile ? (
            <p className="x-profile-bio" style={{ color: 'var(--text-muted)' }}>Loading bio...</p>
          ) : null}

          {/* Open / Public Details (honoring privacy!) */}
          <div className="x-profile-meta-list">
            {profile?.email && (
              <span><Mail size={13} /> {profile.email}</span>
            )}
            {profile?.matricNumber && (
              <span><Hash size={13} /> {profile.matricNumber}</span>
            )}
            {profile?.createdAt && (
              <span><Calendar size={13} /> Joined {formatJoinDate(profile.createdAt)}</span>
            )}
          </div>

          {/* Interests */}
          {Array.isArray(profile?.interests) && profile.interests.length > 0 && (
            <div className="x-profile-interests">
              {profile.interests.slice(0, 8).map((interest) => (
                <span key={interest} className="support-pill">{interest}</span>
              ))}
            </div>
          )}

          {/* Social links (if public) */}
          {hasSocials && (
            <div className="x-profile-socials">
              {socialLinks.twitter && (
                <a href={socialLinks.twitter.startsWith('http') ? socialLinks.twitter : `https://x.com/${socialLinks.twitter.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={12} /> X / Twitter
                </a>
              )}
              {socialLinks.linkedin && (
                <a href={socialLinks.linkedin.startsWith('http') ? socialLinks.linkedin : `https://${socialLinks.linkedin}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={12} /> LinkedIn
                </a>
              )}
              {socialLinks.github && (
                <a href={socialLinks.github.startsWith('http') ? socialLinks.github : `https://github.com/${socialLinks.github.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={12} /> GitHub
                </a>
              )}
            </div>
          )}

          {/* Counts Row */}
          <div className="x-profile-stats">
            <span><strong>{profile?.followingCount ?? profile?.stats?.followingCount ?? 0}</strong> Following</span>
            <span><strong>{profile?.followersCount ?? profile?.stats?.followersCount ?? 0}</strong> Followers</span>
            <span><strong>{profile?.stats?.postsCount ?? posts.length}</strong> Posts</span>
          </div>

          {/* Twitter/X Style Tabs */}
          <div className="x-profile-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'posts'}
              className={`x-profile-tab ${activeTab === 'posts' ? 'active' : ''}`}
              onClick={() => setActiveTab('posts')}
            >
              Posts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'media'}
              className={`x-profile-tab ${activeTab === 'media' ? 'active' : ''}`}
              onClick={() => setActiveTab('media')}
            >
              Media
            </button>
          </div>

          {error && <div className="alert-box error" style={{ marginTop: '10px' }}>{error}</div>}

          {/* Past Posts Feed */}
          <div className="x-profile-posts">
            {loadingPosts ? (
              <div className="support-empty">
                <Loader2 size={16} className="admin-spin" /> Loading {activeTab}...
              </div>
            ) : posts.length === 0 ? (
              <div className="support-empty">
                {activeTab === 'media' ? 'No photos or videos posted yet.' : 'No posts yet.'}
              </div>
            ) : (
              posts.map((post) => (
                <article
                  key={post._id}
                  className="x-profile-post-card"
                  onClick={() => {
                    if (onOpenPost) {
                      onOpenPost(post._id);
                      onClose();
                    }
                  }}
                >
                  {post.title && <div className="x-post-title">{post.title}</div>}
                  <p className="x-post-text">{post.content}</p>
                  {Array.isArray(post.media) && post.media.length > 0 && (
                    <div className="x-post-media-grid">
                      {post.media.slice(0, 4).map((m, idx) =>
                        m.type === 'video' ? (
                          <video
                            key={idx}
                            src={m.url}
                            controls
                            playsInline
                            preload="metadata"
                            className="x-post-media-item"
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <img
                            key={idx}
                            src={m.url}
                            alt={m.name || 'Post media'}
                            className="x-post-media-item"
                          />
                        )
                      )}
                    </div>
                  )}
                  <div className="x-post-metrics">
                    <span><Heart size={12} /> {post.likesCount || 0}</span>
                    <span><MessageSquare size={12} /> {post.commentsCount || 0}</span>
                    <span><Eye size={12} /> {post.viewsCount || 0}</span>
                    <span className="x-post-date">
                      {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
