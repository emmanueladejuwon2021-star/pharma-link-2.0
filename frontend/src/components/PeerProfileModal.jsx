import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  UserPlus,
  UserCheck,
  Award,
  MessageSquare,
  BookOpen,
  Users,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { getUserProfile, toggleFollowUser } from '../api/profile';

export default function PeerProfileModal({
  isOpen,
  onClose,
  peer,
  currentUser,
  token,
  onFollowChanged = null
}) {
  const [profile, setProfile] = useState(peer || null);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState('');

  const peerId = peer?._id || peer?.id;
  const isSelf = Boolean(currentUser?._id && peerId && String(currentUser._id) === String(peerId));
  const canFollow = Boolean(
    currentUser?.verificationStatus === 'verified' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'moderator'
  );

  useEffect(() => {
    if (!isOpen || !peerId) {
      setError('');
      return;
    }
    setProfile(peer);
    if (!token || token.startsWith('demo-')) return;

    let cancelled = false;
    setLoading(true);
    setError('');
    getUserProfile(token, peerId)
      .then((data) => {
        if (!cancelled && data?.profile) {
          setProfile(data.profile);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Unable to load full student profile.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, peerId, token]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !peer) return null;

  const display = profile || peer;
  const followersCount = display.followersCount !== undefined
    ? display.followersCount
    : (display.stats?.followersCount || 0);
  const followingCount = display.followingCount !== undefined
    ? display.followingCount
    : (display.stats?.followingCount || 0);
  const postsCount = display.stats?.postsCount || 0;
  const materialsCount = display.stats?.materialsCount || 0;
  const reputationPoints = display.stats?.reputationPoints ?? 10;

  const handleToggleFollow = async () => {
    if (isSelf || toggling || !peerId) return;
    if (!canFollow) {
      setError('Student verification is required to follow peers.');
      return;
    }
    if (token?.startsWith('demo-')) {
      const next = !display.isFollowing;
      const nextFollowers = Math.max(0, followersCount + (next ? 1 : -1));
      setProfile((prev) => ({
        ...prev,
        isFollowing: next,
        followersCount: nextFollowers,
        stats: { ...(prev?.stats || {}), followersCount: nextFollowers }
      }));
      if (onFollowChanged) onFollowChanged(peerId, next);
      return;
    }
    try {
      setToggling(true);
      setError('');
      const res = await toggleFollowUser(token, peerId);
      const next = Boolean(res.isFollowing);
      const nextFollowers = Math.max(0, followersCount + (next ? 1 : -1));
      setProfile((prev) => ({
        ...prev,
        isFollowing: next,
        followersCount: nextFollowers,
        stats: { ...(prev?.stats || {}), followersCount: nextFollowers }
      }));
      if (onFollowChanged) onFollowChanged(peerId, next);
    } catch (err) {
      setError(err.message || 'Failed to update follow status.');
    } finally {
      setToggling(false);
    }
  };

  const initials = (display.fullName || 'UN')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="peer-profile-modal-backdrop"
    >
      <div className="modal-container" style={{ maxWidth: '440px' }} data-testid="peer-profile-modal">
        <div className="modal-header">
          <div className="modal-title">
            <Users size={16} color="var(--primary)" />
            <span>Student Profile</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-icon-close"
            aria-label="Close student profile"
            data-testid="close-peer-profile-btn"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {error && (
            <div className="alert-box error" style={{ fontSize: '12px', margin: 0 }} data-testid="peer-profile-error">
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  background: 'var(--primary)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '15px',
                  flexShrink: 0
                }}
              >
                {initials}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '14px', color: 'var(--text-main)' }} data-testid="peer-profile-name">
                    {display.fullName || 'Pharmacy Student'}
                  </strong>
                  {display.verificationStatus === 'verified' && (
                    <CheckCircle2 size={13} color="var(--success)" />
                  )}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {display.level || 'Pharmacy'}
                  {display.department ? ` • ${display.department}` : ''}
                </div>
              </div>
            </div>

            {!isSelf && (
              <button
                type="button"
                onClick={handleToggleFollow}
                disabled={toggling || loading}
                className={display.isFollowing ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                data-testid={`peer-follow-btn-${peerId}`}
              >
                {toggling ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : display.isFollowing ? (
                  <UserCheck size={13} />
                ) : (
                  <UserPlus size={13} />
                )}
                <span>{display.isFollowing ? 'Following' : 'Follow'}</span>
              </button>
            )}
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '12px 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              <Loader2 size={15} className="animate-spin" style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
              Loading profile details...
            </div>
          ) : (
            <>
              {display.bio && (
                <p style={{ fontSize: '12.5px', color: 'var(--text-main)', margin: 0, lineHeight: 1.45, background: 'var(--surface-muted)', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  {display.bio}
                </p>
              )}

              {Array.isArray(display.interests) && display.interests.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {display.interests.map((interest, idx) => (
                    <span
                      key={idx}
                      style={{ fontSize: '11px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', padding: '2px 8px', borderRadius: '999px', fontWeight: 500 }}
                    >
                      {interest}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }} data-testid="peer-followers-count">
                    {followersCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Followers</div>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
                    {followingCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Following</div>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                    <MessageSquare size={12} color="var(--primary)" />
                    {postsCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Posts</div>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                    <Award size={12} color="var(--accent)" />
                    {reputationPoints}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Rep</div>
                </div>
              </div>
              {materialsCount > 0 && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <BookOpen size={12} color="var(--primary)" />
                  <span>{materialsCount} Vault materials shared</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
