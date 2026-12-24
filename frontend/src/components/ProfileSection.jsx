import React, { useState, useEffect } from 'react';
import {
  User as UserIcon,
  CheckCircle2,
  Edit3,
  Search,
  BookOpen,
  Award,
  Layers,
  AlertCircle,
  ExternalLink,
  Users,
  UserPlus,
  UserCheck
} from 'lucide-react';
import {
  getMyProfile,
  updateMyProfile,
  listStudentDirectory,
  toggleFollowUser
} from '../api/profile';
import { FALLBACK_USERS } from '../data/mockFallbackData';

const DEPARTMENTS = [
  { code: 'CPH', name: 'Clinical Pharmacy and Biopharmacy' },
  { code: 'PCH', name: 'Pharmaceutical Chemistry' },
  { code: 'PCT', name: 'Pharmaceutics and Pharmaceutical Technology' },
  { code: 'PCG', name: 'Pharmacognosy' },
  { code: 'PCL', name: 'Pharmacology, Therapeutics and Toxicology' }
];

const ELIGIBLE_LEVELS = ['200L', '300L', '400L', '500L'];

export default function ProfileSection({ user, token, onProfileUpdated }) {
  const [activeTab, setActiveTab] = useState('me'); // 'me' | 'directory'
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [togglingFollow, setTogglingFollow] = useState({});

  // Edit form state
  const [formData, setFormData] = useState({
    bio: user?.bio || '',
    department: user?.department || '',
    interests: user?.interests ? user.interests.join(', ') : '',
    linkedin: user?.socialLinks?.linkedin || '',
    twitter: user?.socialLinks?.twitter || ''
  });

  // Directory state
  const [directory, setDirectory] = useState([]);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirLevel, setDirLevel] = useState('all');
  const [dirDept, setDirDept] = useState('all');
  const [dirSearch, setDirSearch] = useState('');

  const isVerified = Boolean(
    profile?.verificationStatus === 'verified' ||
    user?.verificationStatus === 'verified' ||
    user?.role === 'admin' ||
    profile?.role === 'admin'
  );

  const currentUserId = profile?._id || user?._id;
  const currentMatric = profile?.matricNumber || user?.matricNumber;

  const loadProfile = async () => {
    try {
      setLoading(true);
      setError(null);
      if (token?.startsWith('demo-') || !token) {
        if (user) {
          setProfile(user);
          setFormData({
            bio: user.bio || '',
            department: user.department || '',
            interests: user.interests ? user.interests.join(', ') : '',
            linkedin: user.socialLinks?.linkedin || '',
            twitter: user.socialLinks?.twitter || ''
          });
        }
        return;
      }
      const data = await getMyProfile(token);
      setProfile(data.user);
      setFormData({
        bio: data.user.bio || '',
        department: data.user.department || '',
        interests: data.user.interests ? data.user.interests.join(', ') : '',
        linkedin: data.user.socialLinks?.linkedin || '',
        twitter: data.user.socialLinks?.twitter || ''
      });
      if (onProfileUpdated) {
        onProfileUpdated(data.user);
      }
    } catch (err) {
      if (user) {
        setProfile(user);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadDirectory = async () => {
    try {
      setDirLoading(true);
      setError(null);
      if (token?.startsWith('demo-') || !token) {
        let list = [...FALLBACK_USERS];
        if (dirLevel !== 'all') {
          list = list.filter((s) => s.level === dirLevel);
        }
        if (dirDept !== 'all') {
          list = list.filter((s) => s.department === dirDept);
        }
        if (dirSearch.trim()) {
          const q = dirSearch.toLowerCase();
          list = list.filter(
            (s) =>
              s.fullName?.toLowerCase().includes(q) ||
              s.matricNumber?.toLowerCase().includes(q)
          );
        }
        setDirectory(list);
        return;
      }
      const data = await listStudentDirectory(token, {
        level: dirLevel,
        department: dirDept,
        search: dirSearch
      });
      setDirectory(data.students || []);
    } catch (err) {
      let list = [...FALLBACK_USERS];
      if (dirLevel !== 'all') {
        list = list.filter((s) => s.level === dirLevel);
      }
      if (dirDept !== 'all') {
        list = list.filter((s) => s.department === dirDept);
      }
      if (dirSearch.trim()) {
        const q = dirSearch.toLowerCase();
        list = list.filter(
          (s) =>
            s.fullName?.toLowerCase().includes(q) ||
            s.matricNumber?.toLowerCase().includes(q)
        );
      }
      setDirectory(list);
    } finally {
      setDirLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadProfile();
    }
  }, [token]);

  useEffect(() => {
    if (activeTab === 'directory' && token) {
      loadDirectory();
    }
  }, [activeTab, dirLevel, dirDept, dirSearch, token]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      const parsedInterests = formData.interests
        ? formData.interests.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      if (token?.startsWith('demo-') || !token) {
        const updated = {
          ...profile,
          bio: formData.bio,
          department: formData.department || null,
          interests: parsedInterests,
          socialLinks: {
            linkedin: formData.linkedin,
            twitter: formData.twitter
          }
        };
        setProfile(updated);
        setSuccessMsg('Your BD-Pharm student identity profile has been updated!');
        setEditing(false);
        if (onProfileUpdated) {
          onProfileUpdated(updated);
        }
        return;
      }

      const res = await updateMyProfile(token, {
        bio: formData.bio,
        department: formData.department || null,
        interests: parsedInterests,
        socialLinks: {
          linkedin: formData.linkedin,
          twitter: formData.twitter
        }
      });

      setProfile(res.user);
      setSuccessMsg('Your BD-Pharm student identity profile has been updated!');
      setEditing(false);
      if (onProfileUpdated) {
        onProfileUpdated(res.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFollow = async (targetStudent) => {
    if (!isVerified) {
      setError('Student verification is required to follow peers.');
      return;
    }
    try {
      setTogglingFollow((prev) => ({ ...prev, [targetStudent._id]: true }));
      setError(null);

      if (token?.startsWith('demo-') || !token) {
        const newFollowingStatus = !targetStudent.isFollowing;
        setDirectory((prev) =>
          prev.map((s) => {
            if (s._id === targetStudent._id) {
              const currentFollowers = s.followersCount !== undefined
                ? s.followersCount
                : (s.stats?.followersCount || 0);
              const currentFollowing = s.followingCount !== undefined
                ? s.followingCount
                : (s.stats?.followingCount || 0);

              const delta = newFollowingStatus ? 1 : -1;
              const updatedFollowers = Math.max(0, currentFollowers + delta);

              return {
                ...s,
                isFollowing: newFollowingStatus,
                followersCount: updatedFollowers,
                followingCount: currentFollowing,
                stats: {
                  ...(s.stats || {}),
                  followersCount: updatedFollowers,
                  followingCount: currentFollowing
                }
              };
            }
            return s;
          })
        );
        return;
      }

      const res = await toggleFollowUser(token, targetStudent._id);
      const newFollowingStatus = res.isFollowing !== undefined ? res.isFollowing : !targetStudent.isFollowing;

      setDirectory((prev) =>
        prev.map((s) => {
          if (s._id === targetStudent._id) {
            const currentFollowers = s.followersCount !== undefined
              ? s.followersCount
              : (s.stats?.followersCount || 0);
            const currentFollowing = s.followingCount !== undefined
              ? s.followingCount
              : (s.stats?.followingCount || 0);

            const delta = newFollowingStatus ? 1 : -1;
            const updatedFollowers = Math.max(0, currentFollowers + delta);

            return {
              ...s,
              isFollowing: newFollowingStatus,
              followersCount: updatedFollowers,
              followingCount: currentFollowing,
              stats: {
                ...(s.stats || {}),
                followersCount: updatedFollowers,
                followingCount: currentFollowing
              }
            };
          }
          return s;
        })
      );

      setProfile((prev) => {
        if (!prev) return prev;
        const currentStats = prev.stats || {};
        const currentFollowing = currentStats.followingCount !== undefined
          ? currentStats.followingCount
          : (prev.followingCount || 0);
        const delta = newFollowingStatus ? 1 : -1;
        const updatedFollowing = Math.max(0, currentFollowing + delta);
        return {
          ...prev,
          followingCount: updatedFollowing,
          stats: {
            ...currentStats,
            followingCount: updatedFollowing
          }
        };
      });
    } catch (err) {
      setError(err.message || 'Failed to update follow status.');
    } finally {
      setTogglingFollow((prev) => ({ ...prev, [targetStudent._id]: false }));
    }
  };

  const getInitials = (name) => {
    if (!name) return 'UN';
    return name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const deptName = DEPARTMENTS.find((d) => d.code === profile?.department)?.name || '';
  const linkedinHref = profile?.socialLinks?.linkedin
    ? (/^https?:\/\//i.test(profile.socialLinks.linkedin) ? profile.socialLinks.linkedin : `https://${profile.socialLinks.linkedin}`)
    : null;
  const twitterHandle = profile?.socialLinks?.twitter?.trim();
  const twitterHref = twitterHandle
    ? (/^https?:\/\//i.test(twitterHandle) ? twitterHandle : `https://x.com/${twitterHandle.replace(/^@/, '')}`)
    : null;

  return (
    <div className="profile-shell" data-testid="profile-section">
      {/* Top Switcher & Edit Action Row */}
      <div className="profile-top-row">
        <div className="segmented-tabs" role="tablist" aria-label="Profile views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'me'}
            onClick={() => setActiveTab('me')}
            className={`segmented-tab-btn ${activeTab === 'me' ? 'active' : ''}`}
            data-testid="tab-my-profile"
          >
            <UserIcon size={14} />
            My Identity
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'directory'}
            onClick={() => setActiveTab('directory')}
            className={`segmented-tab-btn ${activeTab === 'directory' ? 'active' : ''}`}
            data-testid="tab-directory"
          >
            <Users size={14} />
            Student Directory
          </button>
        </div>

        {activeTab === 'me' && (
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className={editing ? 'btn-secondary' : 'btn-primary'}
            data-testid="edit-profile-btn"
          >
            <Edit3 size={14} />
            {editing ? 'Cancel Edit' : 'Edit Profile'}
          </button>
        )}
      </div>

      {error ? (
        <div className="alert-box error" data-testid="profile-error" style={{ marginBottom: 0 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className="alert-box success" style={{ marginBottom: 0 }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {/* Tab 1: My Identity */}
      {activeTab === 'me' ? (
        <>
          <div className="profile-identity-card">
            <div className="profile-identity-main">
              {/* Avatar Badge */}
              <div className="profile-avatar-lg" data-testid="profile-avatar">
                {getInitials(profile?.fullName)}
                {profile?.verificationStatus === 'verified' && (
                  <span title="Verified Student" className="profile-verified-dot">
                    <CheckCircle2 size={17} color="var(--success)" />
                  </span>
                )}
              </div>

              {/* Profile Info */}
              <div className="profile-identity-body">
                <div className="profile-name-row">
                  <h3 className="profile-name" data-testid="profile-full-name">
                    {profile?.fullName}
                  </h3>
                  <span
                    className={`profile-status-chip ${
                      profile?.verificationStatus === 'verified' ? 'verified' : 'unverified'
                    }`}
                  >
                    {profile?.verificationStatus?.toUpperCase()}
                  </span>
                </div>

                <div className="profile-meta-line">
                  <span><strong>{profile?.level}</strong></span>
                  <span>&middot;</span>
                  <span style={{ textTransform: 'capitalize' }}>{profile?.role?.replace('_', ' ')}</span>
                  <span>&middot;</span>
                  <span>Matric <strong>{profile?.matricNumber}</strong></span>
                  {profile?.email ? (
                    <>
                      <span>&middot;</span>
                      <span style={{ wordBreak: 'break-all' }}>{profile.email}</span>
                    </>
                  ) : null}
                </div>

                {profile?.department ? (
                  <div className="profile-dept-line">
                    {profile.department}{deptName ? ` — ${deptName}` : ''}
                  </div>
                ) : null}

                {profile?.bio ? (
                  <p className="profile-bio" data-testid="profile-bio-text">
                    {profile.bio}
                  </p>
                ) : (
                  <p className="profile-bio-empty">
                    No bio added yet. Tell your faculty peers about your interests.
                  </p>
                )}

                {/* Interests Tags */}
                {profile?.interests && profile.interests.length > 0 ? (
                  <div className="profile-interests-row">
                    {profile.interests.map((interest, idx) => (
                      <span key={idx} className="profile-interest-tag">
                        #{interest}
                      </span>
                    ))}
                  </div>
                ) : null}

                {/* Optional Social Links */}
                {(linkedinHref || twitterHref) && (
                  <div className="profile-links-row">
                    {linkedinHref && (
                      <a href={linkedinHref} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={12} /> LinkedIn
                      </a>
                    )}
                    {twitterHref && (
                      <a href={twitterHref} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={12} /> {twitterHandle.startsWith('@') ? twitterHandle : 'Twitter / X'}
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Unified Stats Strip */}
            <div className="profile-stats-bar">
              <div className="profile-stat-cell">
                <div className="profile-stat-val" style={{ color: 'var(--primary)' }}>
                  {profile?.stats?.postsCount || 0}
                </div>
                <div className="profile-stat-label">Posts</div>
              </div>
              <div className="profile-stat-cell">
                <div className="profile-stat-val" style={{ color: 'var(--secondary)' }}>
                  {profile?.stats?.materialsCount || 0}
                </div>
                <div className="profile-stat-label">Materials</div>
              </div>
              <div className="profile-stat-cell">
                <div className="profile-stat-val" style={{ color: 'var(--accent)' }}>
                  {profile?.stats?.reputationPoints !== undefined ? profile.stats.reputationPoints : 10}
                </div>
                <div className="profile-stat-label">Reputation</div>
              </div>
              <div className="profile-stat-cell" data-testid="profile-stat-followers">
                <div className="profile-stat-val" style={{ color: 'var(--primary)' }}>
                  {profile?.stats?.followersCount !== undefined ? profile.stats.followersCount : (profile?.followersCount || 0)}
                </div>
                <div className="profile-stat-label">Followers</div>
              </div>
              <div className="profile-stat-cell" data-testid="profile-stat-following">
                <div className="profile-stat-val" style={{ color: 'var(--secondary)' }}>
                  {profile?.stats?.followingCount !== undefined ? profile.stats.followingCount : (profile?.followingCount || 0)}
                </div>
                <div className="profile-stat-label">Following</div>
              </div>
            </div>
          </div>

          {/* Edit Profile Form */}
          {editing ? (
            <form
              onSubmit={handleSaveProfile}
              className="auth-form profile-edit-card"
              data-testid="edit-profile-form"
            >
              <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--primary)', marginBottom: '4px' }}>
                Edit Your BD-Pharm Identity
              </h4>

              <div className="form-group">
                <label>Academic Department</label>
                <select
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  data-testid="profile-dept-select"
                >
                  <option value="">Select Primary Department (Optional)</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.code} - {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Bio (Max 300 characters)</label>
                <textarea
                  rows="3"
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  maxLength="300"
                  placeholder="Share your academic interests, pharmacy focus, or career aspirations..."
                  data-testid="profile-bio-input"
                />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right' }}>
                  {formData.bio.length} / 300 characters
                </span>
              </div>

              <div className="form-group">
                <label>Academic & Research Interests (Comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Clinical Pharmacokinetics, Drug Design, Phytotherapy"
                  value={formData.interests}
                  onChange={(e) => setFormData({ ...formData, interests: e.target.value })}
                  data-testid="profile-interests-input"
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label>LinkedIn Profile</label>
                  <input
                    type="text"
                    placeholder="https://linkedin.com/in/username"
                    value={formData.linkedin}
                    onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })}
                  />
                </div>
                <div className="form-group flex-1">
                  <label>Twitter / X Handle</label>
                  <input
                    type="text"
                    placeholder="@handle"
                    value={formData.twitter}
                    onChange={(e) => setFormData({ ...formData, twitter: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="submit-button" disabled={saving} data-testid="save-profile-btn">
                {saving ? 'Saving Profile...' : 'Save Profile Changes'}
              </button>
            </form>
          ) : null}
        </>
      ) : (
        /* Tab 2: Student Directory */
        <div data-testid="student-directory-view">
          {!isVerified && (
            <div className="barrier-card" data-testid="unverified-follow-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={15} />
              <span>Student verification is required to follow peers.</span>
            </div>
          )}

          {/* Filters Toolbar */}
          <div className="profile-dir-toolbar">
            <div className="profile-level-filters">
              <button
                type="button"
                onClick={() => setDirLevel('all')}
                className={`profile-level-btn ${dirLevel === 'all' ? 'active' : ''}`}
              >
                All Levels
              </button>
              {ELIGIBLE_LEVELS.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setDirLevel(lvl)}
                  className={`profile-level-btn ${dirLevel === lvl ? 'active' : ''}`}
                  data-testid={`dir-filter-${lvl}`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="profile-dir-inputs">
              <select
                value={dirDept}
                onChange={(e) => setDirDept(e.target.value)}
                data-testid="dir-dept-select"
              >
                <option value="all">All Departments</option>
                {DEPARTMENTS.map((dept) => (
                  <option key={dept.code} value={dept.code}>
                    {dept.code}
                  </option>
                ))}
              </select>

              <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 0 }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  placeholder="Search peers by name or matric..."
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: '30px' }}
                  data-testid="dir-search-input"
                />
              </div>
            </div>
          </div>

          {dirLoading ? (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '13px' }}>
              Searching student directory...
            </div>
          ) : directory.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', fontSize: '13px' }}>
              No pharmacy students found matching the selected filters.
            </div>
          ) : (
            <div className="feature-grid" style={{ marginTop: 0 }} data-testid="directory-grid">
              {directory.map((student) => {
                const isSelf = Boolean(
                  (currentUserId && student._id === currentUserId) ||
                  (currentMatric && student.matricNumber === currentMatric)
                );
                const followers = student.followersCount !== undefined
                  ? student.followersCount
                  : (student.stats?.followersCount || 0);
                const following = student.followingCount !== undefined
                  ? student.followingCount
                  : (student.stats?.followingCount || 0);

                return (
                  <div key={student._id} className="profile-peer-card" data-testid={`student-card-${student.matricNumber}`}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '14px',
                            fontWeight: 700,
                            flexShrink: 0
                          }}
                        >
                          {getInitials(student.fullName)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <strong style={{ fontSize: '13.5px', color: 'var(--text-main)' }}>{student.fullName}</strong>
                            {student.verificationStatus === 'verified' && (
                              <CheckCircle2 size={13} color="var(--success)" style={{ flexShrink: 0 }} />
                            )}
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                            {student.level} &middot; {student.matricNumber}
                          </div>
                        </div>
                      </div>

                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleToggleFollow(student)}
                          style={{
                            padding: '5px 10px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            borderRadius: '8px',
                            background: student.isFollowing ? 'var(--primary)' : 'var(--surface)',
                            color: student.isFollowing ? '#fff' : 'var(--primary)',
                            border: '1px solid var(--primary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            whiteSpace: 'nowrap',
                            flexShrink: 0
                          }}
                          data-testid={`follow-btn-${student._id}`}
                          disabled={togglingFollow[student._id]}
                        >
                          {student.isFollowing ? (
                            <>
                              <UserCheck size={12} />
                              Following
                            </>
                          ) : (
                            <>
                              <UserPlus size={12} />
                              Follow
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Social connections followers / following stats */}
                    <div className="profile-peer-stats" data-testid={`student-stats-${student._id}`}>
                      <span data-testid={`followers-count-${student._id}`}>
                        <strong style={{ color: 'var(--text-main)' }}>{followers}</strong> Followers
                      </span>
                      <span data-testid={`following-count-${student._id}`}>
                        <strong style={{ color: 'var(--text-main)' }}>{following}</strong> Following
                      </span>
                      {student.department ? (
                        <span style={{ color: 'var(--primary)', fontWeight: 600, marginLeft: 'auto' }}>
                          {student.department}
                        </span>
                      ) : null}
                    </div>

                    {student.bio ? (
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                        {student.bio}
                      </p>
                    ) : null}

                    {student.interests && student.interests.length > 0 ? (
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {student.interests.slice(0, 3).map((item, idx) => (
                          <span key={idx} className="profile-interest-tag" style={{ fontSize: '10.5px', padding: '1px 6px' }}>
                            #{item}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
