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
  Repeat2,
  Bookmark,
  Share2,
  ExternalLink,
  Loader2,
  Lock,
  Ban,
  VolumeX,
  Flag
} from 'lucide-react';
import ReportModal from './ReportModal';
import {
  getUserProfile,
  toggleFollowUser,
  fetchUserPosts,
  toggleBlockUser,
  toggleMuteUser,
  fetchSafetyList
} from '../api/profile';
import { toggleLikePost, toggleReLinkPost, toggleBookmarkPost } from '../api/posts';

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
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'media' | 'likes'
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState(null);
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
    if (token) {
      fetchSafetyList(token)
        .then((res) => {
          setIsBlocked((res.blocked || []).some((u) => String(u._id) === String(peerId)));
          setIsMuted((res.muted || []).some((u) => String(u._id) === String(peerId)));
        })
        .catch(() => {});
    }
  }, [peerId, token]);

  useEffect(() => {
    if (!peerId || !token) return;
    setLoadingPosts(true);
    fetchUserPosts(token, peerId, { tab: activeTab, limit: 25 })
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

  const handleToggleLike = async (e, postId) => {
    e.stopPropagation();
    if (!token) return;
    try {
      const data = await toggleLikePost(token, postId);
      setPosts((prev) =>
        prev.map((p) => {
          if (String(p._id) !== String(postId)) return p;
          const nextLiked = Boolean(data.liked ?? data.hasLiked ?? !p.hasLiked);
          const nextCount = typeof data.likesCount === 'number'
            ? data.likesCount
            : Math.max(0, (Number(p.likesCount) || 0) + (nextLiked ? 1 : -1));
          return { ...p, hasLiked: nextLiked, likesCount: nextCount };
        })
      );
    } catch (err) {
      setError(err.message || 'Could not update like.');
    }
  };

  const handleToggleReLink = async (e, postId) => {
    e.stopPropagation();
    if (!token) return;
    try {
      const data = await toggleReLinkPost(token, postId);
      setPosts((prev) =>
        prev.map((p) => {
          if (String(p._id) !== String(postId)) return p;
          const nextReLinked = Boolean(data.relinked ?? data.hasReLinked ?? !p.hasReLinked);
          const nextCount = typeof data.relinksCount === 'number'
            ? data.relinksCount
            : Math.max(0, (Number(p.relinksCount) || 0) + (nextReLinked ? 1 : -1));
          return { ...p, hasReLinked: nextReLinked, relinksCount: nextCount };
        })
      );
    } catch (err) {
      setError(err.message || 'Could not re-link post.');
    }
  };

  const handleToggleBookmark = async (e, postId) => {
    e.stopPropagation();
    if (!token) return;
    try {
      const data = await toggleBookmarkPost(token, postId);
      setPosts((prev) =>
        prev.map((p) => {
          if (String(p._id) !== String(postId)) return p;
          const nextBookmarked = Boolean(data.bookmarked ?? data.hasBookmarked ?? !p.hasBookmarked);
          return { ...p, hasBookmarked: nextBookmarked };
        })
      );
    } catch (err) {
      setError(err.message || 'Could not update bookmark.');
    }
  };

  const handleSharePost = async (e, post) => {
    e.stopPropagation();
    const url = `${window.location.origin}/#post/${post._id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: post.title || `Post by ${post.author?.fullName || displayName}`,
          text: (post.content || '').slice(0, 120),
          url
        });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedPostId(post._id);
        setTimeout(() => setCopiedPostId((id) => (id === post._id ? null : id)), 2000);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const handleToggleBlock = async () => {
    if (safetyBusy || isMe || !peerId) return;
    setSafetyBusy(true);
    setError('');
    try {
      const data = await toggleBlockUser(token, peerId);
      setIsBlocked(Boolean(data.blocked));
      if (data.blocked) {
        setProfile((prev) => ({ ...prev, isFollowing: false }));
      }
    } catch (err) {
      setError(err.message || 'Could not update block status.');
    } finally {
      setSafetyBusy(false);
    }
  };

  const handleToggleMute = async () => {
    if (safetyBusy || isMe || !peerId) return;
    setSafetyBusy(true);
    setError('');
    try {
      const data = await toggleMuteUser(token, peerId);
      setIsMuted(Boolean(data.muted));
    } catch (err) {
      setError(err.message || 'Could not update mute status.');
    } finally {
      setSafetyBusy(false);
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
                  disabled={followBusy || isBlocked}
                  data-testid="peer-follow-btn"
                >
                  {profile?.isFollowing ? <UserCheck size={14} /> : <UserPlus size={14} />}
                  <span>{profile?.isFollowing ? 'Following' : 'Follow'}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={handleToggleMute}
                  disabled={safetyBusy}
                  title={isMuted ? `Unmute ${displayName}` : `Mute ${displayName} (hide their posts)`}
                  aria-label={isMuted ? 'Unmute user' : 'Mute user'}
                  data-testid="peer-mute-btn"
                >
                  <VolumeX size={14} color={isMuted ? '#d97706' : undefined} />
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={handleToggleBlock}
                  disabled={safetyBusy}
                  title={isBlocked ? `Unblock ${displayName}` : `Block ${displayName}`}
                  aria-label={isBlocked ? 'Unblock user' : 'Block user'}
                  data-testid="peer-block-btn"
                >
                  <Ban size={14} color={isBlocked ? '#dc2626' : undefined} />
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setReportOpen(true)}
                  title={`Report ${displayName}`}
                  aria-label="Report user"
                  data-testid="peer-report-btn"
                >
                  <Flag size={14} />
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
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'likes'}
              className={`x-profile-tab ${activeTab === 'likes' ? 'active' : ''}`}
              onClick={() => setActiveTab('likes')}
            >
              Likes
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
                {activeTab === 'media'
                  ? 'No photos or videos posted yet.'
                  : activeTab === 'likes'
                  ? 'No liked posts yet.'
                  : 'No posts yet.'}
              </div>
            ) : (
              posts.map((post) => {
                const postAuthor = post.author && typeof post.author === 'object' ? post.author : profile;
                const authorName = postAuthor?.fullName || displayName;
                const repliesCount = Number(post.repliesCount ?? post.commentsCount) || 0;
                const relinksCount = Number(post.relinksCount) || 0;
                const likesCount = Number(post.likesCount) || 0;
                const viewsCount = Number(post.viewsCount) || 0;
                return (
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
                    <div className="x-post-author-row">
                      <span className="x-post-author-name">{authorName}</span>
                      {postAuthor?.verificationStatus === 'verified' && (
                        <CheckCircle2 size={12} color="var(--success, #16a34a)" />
                      )}
                      {postAuthor?.level && (
                        <span className="x-post-author-meta">· {postAuthor.level}</span>
                      )}
                      <span className="x-post-date">
                        {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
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
                    <div className="x-post-actions-bar">
                      <button
                        type="button"
                        className="x-post-action-btn"
                        aria-label="Reply to post"
                        title="Reply / view thread"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenPost) {
                            onOpenPost(post._id);
                            onClose();
                          }
                        }}
                      >
                        <MessageSquare size={14} /> <span>{repliesCount}</span>
                      </button>

                      <button
                        type="button"
                        className={`x-post-action-btn ${post.hasReLinked ? 'active-relink' : ''}`}
                        aria-label="Re-link post"
                        aria-pressed={Boolean(post.hasReLinked)}
                        title="Re-link"
                        onClick={(e) => handleToggleReLink(e, post._id)}
                      >
                        <Repeat2 size={14} /> <span>{relinksCount}</span>
                      </button>

                      <button
                        type="button"
                        className={`x-post-action-btn ${post.hasLiked ? 'active-like' : ''}`}
                        aria-label="Like post"
                        aria-pressed={Boolean(post.hasLiked)}
                        title="Like"
                        onClick={(e) => handleToggleLike(e, post._id)}
                      >
                        <Heart size={14} fill={post.hasLiked ? 'currentColor' : 'none'} /> <span>{likesCount}</span>
                      </button>

                      <span className="x-post-action-stat" title="Unique views">
                        <Eye size={14} /> <span>{viewsCount}</span>
                      </span>

                      <button
                        type="button"
                        className={`x-post-action-btn ${post.hasBookmarked ? 'active-bookmark' : ''}`}
                        aria-label="Bookmark post"
                        aria-pressed={Boolean(post.hasBookmarked)}
                        title="Bookmark"
                        onClick={(e) => handleToggleBookmark(e, post._id)}
                      >
                        <Bookmark size={14} fill={post.hasBookmarked ? 'currentColor' : 'none'} />
                      </button>

                      <button
                        type="button"
                        className="x-post-action-btn"
                        aria-label="Share post"
                        title="Share link"
                        onClick={(e) => handleSharePost(e, post)}
                      >
                        <Share2 size={14} />
                        {copiedPostId === post._id && <span style={{ fontSize: '0.7rem' }}>Copied</span>}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>
      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        contentType="user"
        contentId={peerId}
        token={token}
        user={currentUser}
      />
    </div>
  );
}
