import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ShieldCheck,
  Bell,
  Compass,
  HelpCircle,
  Layers,
  User as UserIcon,
  GraduationCap,
  LogOut,
  CheckCircle2,
  Search,
  ShieldAlert,
  Trophy,
  Sun,
  Moon,
  MessageCircle
} from 'lucide-react';
import AuthModal from './components/AuthModal';
import FeedSection from './components/FeedSection';
import LegalModal from './components/LegalModal';
import WaitingListScreen from './components/WaitingListScreen';
import AdminAccessModal from './components/AdminAccessModal';
import { SkeletonList } from './components/ui/StatePrimitives';
import { fetchUnreadCount } from './api/notifications';
import { fetchUnreadMessagesCount } from './api/chat';

const VerificationSection = lazy(() => import('./components/VerificationSection'));
const AcademicSection = lazy(() => import('./components/AcademicSection'));
const ProfileSection = lazy(() => import('./components/ProfileSection'));
const MaterialsSection = lazy(() => import('./components/MaterialsSection'));
const AnnouncementsSection = lazy(() => import('./components/AnnouncementsSection'));
const AdminConsole = lazy(() => import('./components/AdminConsole'));
const AdminInviteScreen = lazy(() => import('./components/AdminInviteScreen'));
const ResetPasswordScreen = lazy(() => import('./components/ResetPasswordScreen'));
const MessagesSection = lazy(() => import('./components/MessagesSection'));
const SearchModal = lazy(() => import('./components/SearchModal'));
const NotificationsModal = lazy(() => import('./components/NotificationsModal'));
const GamificationSection = lazy(() => import('./components/GamificationSection'));
const HelpSupportModal = lazy(() => import('./components/HelpSupportModal'));
const QuizQuestsSection = lazy(() => import('./components/QuizQuestsSection'));
const PeerProfileModal = lazy(() => import('./components/PeerProfileModal'));
import './App.css';

export default function App() {
  const [health, setHealth] = useState({
    loading: true,
    status: 'checking',
    data: null,
    error: null
  });

  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('pharmalink_token') || null);
  const [activeView, setActiveView] = useState('feed'); // 'feed' | 'verification' | 'levels' | 'profile' | 'vault' | 'pans' | 'admin'
  const [vaultTab, setVaultTab] = useState('materials'); // 'materials' | 'courses'
  const [selectedPostId, setSelectedPostId] = useState(() => {
    try {
      const m = window.location.hash.match(/^#post\/([^/?#]+)$/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (_) {
      return null;
    }
  });
  const [adminInviteToken, setAdminInviteToken] = useState(() => {
    try {
      const m = window.location.hash.match(/^#admin-invite=([A-Za-z0-9_-]+)$/);
      if (m) {
        window.history.replaceState(null, '', '#home');
        return m[1];
      }
    } catch (_) {}
    return null;
  });
  const [passwordResetToken, setPasswordResetToken] = useState(() => {
    try {
      const m = window.location.hash.match(/^#reset-password=([A-Za-z0-9_-]+)$/);
      if (m) {
        window.history.replaceState(null, '', '#home');
        return decodeURIComponent(m[1]);
      }
    } catch (_) {}
    return null;
  });

  useEffect(() => {
    const applyHashRoute = (hashValue) => {
      try {
        const h = hashValue || window.location.hash || '';
        const inviteMatch = h.match(/^#admin-invite=([A-Za-z0-9_-]+)$/);
        if (inviteMatch) {
          setAdminInviteToken(inviteMatch[1]);
          window.history.replaceState(null, '', '#home');
          return;
        }
        const resetMatch = h.match(/^#reset-password=([A-Za-z0-9_-]+)$/);
        if (resetMatch) {
          setPasswordResetToken(decodeURIComponent(resetMatch[1]));
          window.history.replaceState(null, '', '#home');
          return;
        }
        const m = h.match(/^#post\/([^/?#]+)$/);
        if (m) {
          setSelectedPostId(decodeURIComponent(m[1]));
          setActiveView('feed');
          return;
        }
        if (h === '#messages') setActiveView('messages');
        else if (h === '#vault') setActiveView('vault');
        else if (h === '#pans') setActiveView('pans');
        else if (h === '#feed') setActiveView('feed');
      } catch (_) {}
    };

    applyHashRoute(window.location.hash);

    const syncHash = () => applyHashRoute(window.location.hash);
    window.addEventListener('hashchange', syncHash);

    const onSwMessage = (event) => {
      if (event.data?.type === 'BDPHARM_NAVIGATE' && event.data?.url) {
        const hashIdx = event.data.url.indexOf('#');
        if (hashIdx >= 0) applyHashRoute(event.data.url.slice(hashIdx));
      }
    };
    if (navigator?.serviceWorker?.addEventListener) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      window.removeEventListener('hashchange', syncHash);
      if (navigator?.serviceWorker?.removeEventListener) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, []);

  const openPostInFeed = (postId) => {
    if (!postId) {
      setActiveView('feed');
      return;
    }
    setSelectedPostId(postId);
    setActiveView('feed');
    try {
      window.history.replaceState(null, '', `#post/${encodeURIComponent(postId)}`);
    } catch (_) {}
  };

  const clearSelectedPost = () => {
    setSelectedPostId(null);
    try {
      if (window.location.hash.startsWith('#post/')) {
        window.history.replaceState(null, '', '#feed');
      }
    } catch (_) {}
  };

  // Modals
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [legalTab, setLegalTab] = useState(null);
  const [isAdminAccessOpen, setIsAdminAccessOpen] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState(null);
  const [chatTargetPeer, setChatTargetPeer] = useState(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const adminTapCountRef = useRef(0);
  const adminTapTimerRef = useRef(null);

  useEffect(() => () => {
    if (adminTapTimerRef.current) {
      clearTimeout(adminTapTimerRef.current);
    }
  }, []);

  const openPeerProfile = (peer) => {
    if (!peer) {
      setActiveView('profile');
      return;
    }
    const peerId = peer._id || peer.id;
    if (user?._id && peerId && String(user._id) === String(peerId)) {
      setActiveView('profile');
      return;
    }
    setSelectedPeer(peer);
  };
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('pharmalink_theme');
      if (saved === 'light' || saved === 'dark') return saved;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches) {
        return 'dark';
      }
    } catch (_) {}
    return 'light';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#000000' : '#047857');
    }
    try {
      localStorage.setItem('pharmalink_theme', theme);
    } catch (_) {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json ? res.json() : {};
      })
      .then((data) => {
        setHealth({
          loading: false,
          status: 'online',
          data,
          error: null
        });
      })
      .catch((err) => {
        setHealth({
          loading: false,
          status: 'offline',
          data: null,
          error: err.message
        });
      });
  }, []);

  // Fetch authenticated session if token exists
  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }

    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        if (!res.ok) throw new Error('Session invalid');
        return res.json();
      })
      .then((data) => {
        setUser(data.user);
        // Load initial unread notifications & messages count
        fetchUnreadCount({ token })
          .then((nd) => setUnreadNotifCount(nd.unreadCount || 0))
          .catch(() => {});
        if (data.user?.verificationStatus === 'verified' || data.user?.role === 'admin' || data.user?.role === 'moderator') {
          fetchUnreadMessagesCount({ token })
            .then((md) => setUnreadMessagesCount(md.unreadCount || 0))
            .catch(() => {});
        }
      })
      .catch(() => {
        localStorage.removeItem('pharmalink_token');
        localStorage.removeItem('pharmalink_user');
        setToken(null);
        setUser(null);
      });
  }, [token]);

  const handleAuthSuccess = (newToken, newUser) => {
    localStorage.setItem('pharmalink_token', newToken);
    if (newUser) {
      localStorage.setItem('pharmalink_user', JSON.stringify(newUser));
    }
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('pharmalink_token');
    localStorage.removeItem('pharmalink_user');
    setToken(null);
    setUser(null);
    setActiveView('feed');
  };

  const handleStatusUpdated = (newStatus) => {
    if (user) {
      setUser({ ...user, verificationStatus: newStatus });
    }
  };

  const isStaff = user && (user.role === 'admin' || user.role === 'moderator');
  const isLockedUnverified = Boolean(user && !isStaff && (user.verificationStatus !== 'verified' || user.isSuspended));

  const handleSecretAdminTap = () => {
    if (adminTapTimerRef.current) {
      clearTimeout(adminTapTimerRef.current);
    }
    adminTapCountRef.current += 1;

    if (adminTapCountRef.current >= 7) {
      adminTapCountRef.current = 0;
      if (isStaff) {
            setActiveView('admin');
      } else {
        setIsAdminAccessOpen(true);
      }
      return;
    }

    adminTapTimerRef.current = setTimeout(() => {
      adminTapCountRef.current = 0;
      adminTapTimerRef.current = null;
    }, 2500);
  };

  const handleAdminAuthSuccess = (newToken, newUser) => {
    handleAuthSuccess(newToken, newUser);
    setActiveView('admin');
  };

  return (
    <div className="app-container" data-testid="pharmalink-app">
      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div
            className="logo-badge"
            onClick={handleSecretAdminTap}
            data-testid="logo-badge"
            style={{
              userSelect: 'none',
              WebkitUserSelect: 'none',
              touchAction: 'manipulation'
            }}
          >
            PANS
          </div>
          <div className="brand-title">
            BD-Pharm
            <span className="tagline">| UNILAG Pharmacy Network</span>
          </div>
        </div>

        <div className="header-actions">
          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle-btn"
            className="header-icon-btn"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            <span className="theme-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>

          {user ? (
            <>
              {!isLockedUnverified && (
                <>
                  {/* Global Search Button */}
                  <button
                    onClick={() => setIsSearchOpen(true)}
                    data-testid="header-search-btn"
                    className="header-icon-btn"
                    title="Search (Posts, Vault, Students)"
                    aria-label="Search BD-Pharm"
                  >
                    <Search size={15} />
                    <span className="search-hint">Search</span>
                  </button>

                  {/* Notifications Button */}
                  <button
                    onClick={() => setIsNotificationsOpen(true)}
                    data-testid="header-notifications-btn"
                    className="header-icon-btn"
                    title="Notifications"
                    aria-label="Notifications"
                    style={{ position: 'relative' }}
                  >
                    <Bell size={16} />
                    {unreadNotifCount > 0 && (
                      <span
                        data-testid="unread-badge"
                        style={{
                          position: 'absolute',
                          top: '-4px',
                          right: '-4px',
                          background: 'var(--danger)',
                          color: '#ffffff',
                          fontSize: '10px',
                          fontWeight: 700,
                          borderRadius: '999px',
                          padding: '1px 5px',
                          lineHeight: 1.2
                        }}
                      >
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                </>
              )}

              {/* User Session Badge */}
              <div
                className="user-badge"
                data-testid="user-session-badge"
                style={{ cursor: isLockedUnverified ? 'default' : 'pointer' }}
                onClick={() => {
                  if (!isLockedUnverified) setActiveView('profile');
                }}
                title={isLockedUnverified ? 'Awaiting Verification' : 'View profile'}
              >
                <span className="user-avatar" aria-hidden="true">
                  {(user.fullName || 'U').charAt(0).toUpperCase()}
                </span>
                <span className="user-pill-name">
                  <strong className="user-badge-text">
                    {user.fullName || ''}
                  </strong>
                  <span className="user-pill-level">{user.level}</span>
                </span>
                {user.verificationStatus === 'verified' && (
                  <span
                    title="Verified Pharmacy Student"
                    style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
                  >
                    <CheckCircle2 size={13} color="var(--success)" />
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="signout-btn"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={15} />
                <span className="signout-label">Sign out</span>
              </button>
            </>
          ) : null}
        </div>
      </header>

      {/* Main Body */}
      <div className="app-body">
        {/* Sidebar (hidden inside dedicated Admin Console sidebar shell) */}
        {!isLockedUnverified && !(activeView === 'admin' && isStaff) && (
        <aside className="sidebar" aria-label="Primary navigation">
          <div className="nav-group-label">Main</div>
          <a
            href="#feed"
            className={`nav-link ${activeView === 'feed' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              clearSelectedPost();
              setActiveView('feed');
            }}
            data-testid="nav-feed"
          >
            <Compass />
            <span>Home</span>
          </a>
          <a
            href="#messages"
            className={`nav-link ${activeView === 'messages' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('messages');
            }}
            data-testid="nav-messages"
          >
            <MessageCircle />
            <span>Messages</span>
            {unreadMessagesCount > 0 && (
              <span className="nav-badge" data-testid="nav-messages-badge">
                {unreadMessagesCount}
              </span>
            )}
          </a>
          <a
            href="#vault"
            className={`nav-link ${activeView === 'vault' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('vault');
            }}
            data-testid="nav-vault"
          >
            <BookOpen />
            <span>Vault</span>
          </a>
          <a
            href="#levels"
            className={`nav-link ${activeView === 'levels' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('levels');
            }}
            data-testid="nav-levels"
          >
            <GraduationCap />
            <span>Courses</span>
          </a>
          <a
            href="#pans"
            className={`nav-link ${activeView === 'pans' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('pans');
            }}
            data-testid="nav-pans"
          >
            <Bell />
            <span>PANS</span>
          </a>

          <div className="nav-divider" />
          <div className="nav-group-label">Study & Rank</div>
          <a
            href="#quizzes"
            className={`nav-link ${activeView === 'quizzes' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('quizzes');
            }}
            data-testid="nav-quizzes"
          >
            <Layers />
            <span>Quizzes</span>
          </a>
          <a
            href="#leaderboards"
            className={`nav-link ${activeView === 'gamification' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('gamification');
            }}
            data-testid="nav-gamification"
          >
            <Trophy />
            <span>Leaderboards</span>
          </a>

          <div className="nav-divider" />
          <div className="nav-group-label">Account</div>
          <a
            href="#profile"
            className={`nav-link ${activeView === 'profile' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('profile');
            }}
            data-testid="nav-profile"
          >
            <UserIcon />
            <span>Profile</span>
          </a>
          <a
            href="#verification"
            className={`nav-link ${activeView === 'verification' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('verification');
            }}
            data-testid="nav-verification"
          >
            <ShieldCheck />
            <span>Verify</span>
          </a>
          {isStaff && (
            <a
              href="#admin"
              className={`nav-link ${activeView === 'admin' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                setActiveView('admin');
              }}
              data-testid="nav-admin"
              style={{ color: 'var(--accent, #eab308)' }}
            >
              <ShieldAlert />
              <span>Admin</span>
            </a>
          )}
          <a
            href="#support"
            className="nav-link"
            data-testid="nav-support"
            onClick={(e) => {
              e.preventDefault();
              setIsSupportOpen(true);
            }}
          >
            <HelpCircle />
            <span>Help</span>
          </a>
        </aside>
        )}

        {/* Content */}
        <main className="main-content">
          <Suspense
            fallback={<SkeletonList count={2} lines={3} withAvatar />}
          >
          {adminInviteToken ? (
            <AdminInviteScreen
              inviteToken={adminInviteToken}
              currentUser={user}
              onAuthSuccess={(newToken, newUser) => {
                setAdminInviteToken(null);
                handleAuthSuccess(newToken, newUser);
                setActiveView('admin');
              }}
              onClose={() => setAdminInviteToken(null)}
            />
          ) : passwordResetToken ? (
            <ResetPasswordScreen
              resetToken={passwordResetToken}
              onDone={() => {
                setPasswordResetToken(null);
                handleLogout();
              }}
            />
          ) : !user ? (
            <>
              <div className="notice-box">
                <strong>Welcome to BD-Pharm:</strong> A dedicated, private academic and social network
                restricted strictly to verified 200L–500L Pharmacy students at the University of Lagos.
              </div>
              <AuthModal onAuthSuccess={handleAuthSuccess} />
            </>
          ) : isLockedUnverified ? (
            <WaitingListScreen
              user={user}
              token={token}
              onUserUpdated={(updated) => {
                setUser(updated);
                try {
                  localStorage.setItem('pharmalink_user', JSON.stringify(updated));
                } catch (_) {}
              }}
              onLogout={handleLogout}
              onOpenSupport={() => setIsSupportOpen(true)}
            />
          ) : (
            <div>
              {/* Verification Section */}
              {activeView === 'verification' && (
                <VerificationSection
                  user={user}
                  token={token}
                  onStatusUpdated={handleStatusUpdated}
                />
              )}

              {/* Academic Structure Section (EPIC-004) */}
              {activeView === 'levels' && <AcademicSection user={user} token={token} />}

              {/* User Profile, Student Directory & Verification */}
              {activeView === 'profile' && (
                <div className="profile-shell">
                  <ProfileSection
                    user={user}
                    token={token}
                    onProfileUpdated={(updatedUser) => setUser(updatedUser)}
                    onSelectPeer={openPeerProfile}
                  />
                  <VerificationSection
                    user={user}
                    token={token}
                    onStatusUpdated={handleStatusUpdated}
                  />
                </div>
              )}

              {/* Direct Messages / Chat Section */}
              {activeView === 'messages' && (
                <MessagesSection
                  user={user}
                  token={token}
                  initialPeer={chatTargetPeer}
                  onClearInitialPeer={() => setChatTargetPeer(null)}
                  onUnreadChange={(cnt) => setUnreadMessagesCount(cnt)}
                  onSelectPeer={openPeerProfile}
                />
              )}

              {/* Vault: Materials & Courses (decluttered with tabs) */}
              {activeView === 'vault' && (
                <div>
                  <div
                    className="segmented-tabs"
                    style={{ marginBottom: '10px' }}
                    role="tablist"
                    aria-label="Vault sections"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultTab === 'materials'}
                      onClick={() => setVaultTab('materials')}
                      className={`segmented-tab-btn ${vaultTab === 'materials' ? 'active' : ''}`}
                    >
                      Materials
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultTab === 'courses'}
                      onClick={() => setVaultTab('courses')}
                      className={`segmented-tab-btn ${vaultTab === 'courses' ? 'active' : ''}`}
                    >
                      Courses
                    </button>
                  </div>
                  {vaultTab === 'materials' ? (
                    <MaterialsSection user={user} token={token} onSelectUploader={openPeerProfile} />
                  ) : (
                    <AcademicSection user={user} token={token} />
                  )}
                </div>
              )}

              {/* Official PANS Announcements Section (EPIC-015) */}
              {activeView === 'pans' && <AnnouncementsSection user={user} token={token} />}

              {/* Points, Badges & Leaderboards (EPIC-018 & EPIC-021) */}
              {activeView === 'gamification' && (
                <GamificationSection token={token} user={user} onSelectStudent={openPeerProfile} />
              )}

              {/* Daily Dose Quizzes & Side Quests (EPIC-019 & EPIC-020) */}
              {activeView === 'quizzes' && <QuizQuestsSection user={user} token={token} />}

              {/* Admin Console & Verification Queue (dedicated sidebar shell) */}
              {activeView === 'admin' && isStaff && (
                <AdminConsole
                  token={token}
                  currentUser={user}
                  onExitAdmin={() => setActiveView('feed')}
                />
              )}

              {/* Clean Home Feed View */}
              {activeView === 'feed' && (
                <div>
                  <FeedSection
                    user={user}
                    token={token}
                    selectedPostId={selectedPostId}
                    onClearSelectedPost={clearSelectedPost}
                    onSelectAuthor={openPeerProfile}
                    onGoToVerification={() => setActiveView('verification')}
                  />

                  <div className="card" data-testid="authenticated-dashboard" style={{ marginTop: '10px', marginBottom: 0 }}>
                    <h2 className="card-title">Welcome back, {user.fullName}!</h2>
                    <p className="card-subtitle">
                      Academic Level: <strong>{user.level}</strong> &bull; Verification Status:{' '}
                      <span
                        style={{
                          textTransform: 'uppercase',
                          fontWeight: 600,
                          color: user.verificationStatus === 'verified' ? 'var(--success)' : 'var(--accent)'
                        }}
                      >
                        {user.verificationStatus}
                      </span>
                    </p>

                    <div className="feature-grid">
                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setActiveView('pans')}
                        data-testid="home-shortcut-pans"
                      >
                        <h4>PANS Announcements</h4>
                        <p>
                          Stay informed with official faculty news, election circulars, and level representative updates.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setIsSearchOpen(true)}
                        data-testid="home-shortcut-search"
                      >
                        <h4>Global Search & Discovery</h4>
                        <p>
                          Instantly find lecture notes, past questions, and fellow pharmacy students across 200L to 500L.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setActiveView('vault')}
                        data-testid="home-shortcut-vault"
                      >
                        <h4>Materials Vault</h4>
                        <p>
                          Access verified pharmacy lecture notes, past questions, lab resources, and summary sheets.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setActiveView('verification')}
                        data-testid="home-shortcut-verification"
                      >
                        <h4>Student Verification</h4>
                        <p>
                          Current status:{' '}
                          <strong style={{ textTransform: 'capitalize' }}>
                            {user.verificationStatus}
                          </strong>.
                          Submit your UNILAG ID card or signed course form for community privileges.
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
      {/* Global Search Modal (EPIC-013) */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        token={token}
        user={user}
        onSelectPost={(post) => openPostInFeed(post?._id)}
        onSelectMaterial={() => setActiveView('vault')}
        onSelectCourse={() => {
          setActiveView('vault');
          setVaultTab('courses');
        }}
        onSelectStudent={(stu) => openPeerProfile(stu)}
      />

      {/* Peer Student Profile Modal */}
      <PeerProfileModal
        isOpen={Boolean(selectedPeer)}
        onClose={() => setSelectedPeer(null)}
        peer={selectedPeer}
        currentUser={user}
        token={token}
        onOpenChat={(peer) => {
          setChatTargetPeer(peer);
          setActiveView('messages');
        }}
        onOpenPost={(postId) => openPostInFeed(postId)}
      />

      {/* Notifications Modal (EPIC-014) */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        token={token}
        onNotificationCountChange={(cnt) => setUnreadNotifCount(cnt)}
        onSelectPost={(postId) => openPostInFeed(postId)}
        onSelectMaterial={() => setActiveView('vault')}
        onSelectAnnouncement={() => setActiveView('pans')}
        onSelectPeer={(peer) => openPeerProfile(peer)}
      />

      {/* Help & Support Modal (EPIC-023) */}
      <HelpSupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        token={token}
        currentUser={user}
      />
      </Suspense>

      {/* Secret multi-tap Admin Sign-In Modal */}
      <AdminAccessModal
        isOpen={isAdminAccessOpen}
        onClose={() => setIsAdminAccessOpen(false)}
        onAdminAuthSuccess={handleAdminAuthSuccess}
      />

      {/* Mobile Bottom Navigation Bar (hidden inside Admin Console) */}
      {user && !isLockedUnverified && !(activeView === 'admin' && isStaff) && (
        <nav className="mobile-nav" data-testid="mobile-nav" aria-label="Mobile navigation">
          <button
            type="button"
            onClick={() => setActiveView('feed')}
            className={`mobile-nav-link ${activeView === 'feed' ? 'active' : ''}`}
            data-testid="mobile-nav-feed"
          >
            <Compass />
            <span>Feed</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('messages')}
            className={`mobile-nav-link ${activeView === 'messages' ? 'active' : ''}`}
            data-testid="mobile-nav-messages"
            style={{ position: 'relative' }}
          >
            <MessageCircle />
            <span>Chat</span>
            {unreadMessagesCount > 0 && (
              <span className="mobile-nav-badge">{unreadMessagesCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('vault')}
            className={`mobile-nav-link ${activeView === 'vault' ? 'active' : ''}`}
            data-testid="mobile-nav-vault"
          >
            <BookOpen />
            <span>Vault</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('pans')}
            className={`mobile-nav-link ${activeView === 'pans' ? 'active' : ''}`}
            data-testid="mobile-nav-pans"
          >
            <Bell />
            <span>PANS</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('profile')}
            className={`mobile-nav-link ${activeView === 'profile' ? 'active' : ''}`}
            data-testid="mobile-nav-profile"
          >
            <UserIcon />
            <span>Profile</span>
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`mobile-nav-link ${activeView === 'admin' ? 'active' : ''}`}
              data-testid="mobile-nav-admin"
              style={{ color: activeView === 'admin' ? 'var(--primary)' : 'var(--accent, #eab308)' }}
            >
              <ShieldAlert />
              <span>Admin</span>
            </button>
          )}
        </nav>
      )}

      {/* Footer */}
      <footer className="app-footer">
        BD-Pharm &copy; {new Date().getFullYear()} Faculty of Pharmacy, University of Lagos. All rights reserved.
        {' · '}
        <button
          type="button"
          onClick={() => setLegalTab('guidelines')}
          data-testid="open-guidelines-btn"
          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', font: 'inherit', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
        >
          Guidelines
        </button>
        {' · '}
        <button
          type="button"
          onClick={() => setLegalTab('privacy')}
          data-testid="open-privacy-btn"
          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', font: 'inherit', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
        >
          Privacy
        </button>
        {' · '}
        <button
          type="button"
          onClick={() => setLegalTab('terms')}
          data-testid="open-terms-btn"
          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', font: 'inherit', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
        >
          Terms
        </button>
        {' · '}
        <button
          type="button"
          onClick={() => setIsSupportOpen(true)}
          data-testid="open-support-btn"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--primary)',
            cursor: 'pointer',
            padding: 0,
            font: 'inherit',
            textDecoration: 'underline'
          }}
        >
          Help & Support
        </button>
        {' · '}
        {health.status === 'online' ? (
          <span className="status-pill online footer-status" data-testid="api-status-online">
            <span className="indicator-dot"></span>
            Core API Connected
          </span>
        ) : (
          <span className="status-pill offline footer-status" data-testid="api-status-offline">
            <span className="indicator-dot"></span>
            {health.loading ? 'Connecting API...' : 'API Detached'}
          </span>
        )}
      </footer>
      <LegalModal
        isOpen={Boolean(legalTab)}
        initialTab={legalTab || 'guidelines'}
        onClose={() => setLegalTab(null)}
      />
    </div>
  );
}
