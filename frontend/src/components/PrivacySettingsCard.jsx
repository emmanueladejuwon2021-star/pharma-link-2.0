import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, Bell, BellOff, Download } from 'lucide-react';
import { updateMyProfile, fetchSafetyList, toggleBlockUser, toggleMuteUser } from '../api/profile';
import {
  isPushSupported,
  getCurrentPushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
  sendTestPushNotification
} from '../utils/pushClient';

const DEFAULT_PRIVACY = {
  showEmail: false,
  showMatricNumber: false,
  showSocialLinks: true,
  showOnlineStatus: true,
  showReadReceipts: true,
  allowDMs: 'everyone'
};

const DEFAULT_NOTIF_PREFS = {
  likes: true,
  comments: true,
  relinks: true,
  follows: true,
  announcements: true,
  materials: true
};

export default function PrivacySettingsCard({ profile, token, onUpdated }) {
  const [privacy, setPrivacy] = useState({ ...DEFAULT_PRIVACY, ...(profile?.privacy || {}) });
  const [notifPrefs, setNotifPrefs] = useState({
    ...DEFAULT_NOTIF_PREFS,
    ...(profile?.notificationPreferences || {})
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Web Push & PWA Install state
  const pushSupported = isPushSupported();
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean(window.navigator?.standalone)
    );
  });

  useEffect(() => {
    setPrivacy({ ...DEFAULT_PRIVACY, ...(profile?.privacy || {}) });
  }, [profile?.privacy]);

  useEffect(() => {
    setNotifPrefs({ ...DEFAULT_NOTIF_PREFS, ...(profile?.notificationPreferences || {}) });
  }, [profile?.notificationPreferences]);

  const [safetyList, setSafetyList] = useState({ blocked: [], muted: [] });

  useEffect(() => {
    if (!pushSupported) return;
    getCurrentPushSubscription().then((sub) => setPushSubscribed(Boolean(sub)));
  }, [pushSupported]);

  useEffect(() => {
    if (!token) return;
    fetchSafetyList(token)
      .then((res) => setSafetyList({ blocked: res.blocked || [], muted: res.muted || [] }))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const savePrivacy = async (next) => {
    setPrivacy(next);
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await updateMyProfile(token, { privacy: next });
      if (res?.user && onUpdated) onUpdated(res.user);
      setMsg('Privacy settings saved.');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setErr(e.message || 'Could not update privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  const saveNotifPrefs = async (next) => {
    setNotifPrefs(next);
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await updateMyProfile(token, { notificationPreferences: next });
      if (res?.user && onUpdated) onUpdated(res.user);
      setMsg('Notification preferences saved.');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setErr(e.message || 'Could not update notification preferences.');
    } finally {
      setSaving(false);
    }
  };

  const toggleNotifPref = (key) => saveNotifPrefs({ ...notifPrefs, [key]: !notifPrefs[key] });

  const handleTogglePush = async () => {
    setPushBusy(true);
    setMsg('');
    setErr('');
    try {
      if (pushSubscribed) {
        await unsubscribeFromPush(token);
        setPushSubscribed(false);
        setMsg('Outside-app push notifications turned off.');
      } else {
        const res = await subscribeToPush(token);
        setPushSubscribed(true);
        setMsg(res?.message || 'Outside-app push notifications enabled!');
      }
    } catch (e) {
      setErr(e.message || 'Could not update push notifications.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setMsg('');
    setErr('');
    try {
      const res = await sendTestPushNotification(token);
      setMsg(res?.message || 'Test notification sent!');
    } catch (e) {
      setErr(e.message || 'Could not send test notification.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    try {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setInstallPrompt(null);
    } catch {
      // User dismissed prompt
    }
  };

  const toggle = (key) => savePrivacy({ ...privacy, [key]: !privacy[key] });
  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  return (
    <section className="card" data-testid="privacy-settings-card" style={{ marginTop: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <Lock size={16} color="var(--primary)" />
        <h3 className="card-title" style={{ margin: 0, fontSize: '0.98rem' }}>Privacy, Messaging &amp; App Alerts</h3>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Control profile visibility, direct messages, outside-app push alerts, and home-screen install.
      </p>

      {msg && (
        <div className="alert-box success" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <CheckCircle2 size={14} /> <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="alert-box error" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
          <AlertCircle size={14} /> <span>{err}</span>
        </div>
      )}

      <div className="privacy-grid">
        <label className="privacy-row">
          <span>
            <strong>Show UNILAG email</strong>
            <small>Let peers see your email on your public profile</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showEmail)} disabled={saving} onChange={() => toggle('showEmail')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show matric number</strong>
            <small>Keep hidden for extra privacy by default</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showMatricNumber)} disabled={saving} onChange={() => toggle('showMatricNumber')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show social links</strong>
            <small>Display your X, LinkedIn, and GitHub links</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showSocialLinks)} disabled={saving} onChange={() => toggle('showSocialLinks')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Show online status</strong>
            <small>Show green online dot and &ldquo;last seen&rdquo; time</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showOnlineStatus)} disabled={saving} onChange={() => toggle('showOnlineStatus')} />
        </label>

        <label className="privacy-row">
          <span>
            <strong>Read receipts</strong>
            <small>Let people see blue double-ticks when you read their chat</small>
          </span>
          <input type="checkbox" checked={Boolean(privacy.showReadReceipts)} disabled={saving} onChange={() => toggle('showReadReceipts')} />
        </label>

        <div className="privacy-row">
          <span>
            <strong>Who can message me</strong>
            <small>Control who can start a new chat with you</small>
          </span>
          <select
            value={privacy.allowDMs || 'everyone'}
            disabled={saving}
            onChange={(e) => savePrivacy({ ...privacy, allowDMs: e.target.value })}
            aria-label="Who can message me"
            style={{ width: 'auto', minWidth: '140px' }}
          >
            <option value="everyone">Everyone</option>
            <option value="followers">People I follow</option>
            <option value="nobody">Nobody</option>
          </select>
        </div>

        <div className="privacy-row" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <span>
            <strong>Outside-app push notifications</strong>
            <small>
              {pushSupported
                ? 'Get phone/desktop alerts for new posts, likes, comments & messages'
                : 'Not supported by this browser'}
            </small>
          </span>
          <div className="pwa-status-row" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={pushSubscribed ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
              disabled={!pushSupported || pushBusy}
              onClick={handleTogglePush}
              data-testid="toggle-push-btn"
            >
              {pushSubscribed ? <BellOff size={14} /> : <Bell size={14} />}
              <span>{pushSubscribed ? 'Disable Alerts' : 'Enable Alerts'}</span>
            </button>
            {pushSubscribed && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={pushBusy}
                onClick={handleTestPush}
              >
                Send Test
              </button>
            )}
          </div>
        </div>

        <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }} data-testid="notification-preferences-group">
          <strong style={{ fontSize: '0.84rem' }}>Notification Preferences (Mute by Type)</strong>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '-4px' }}>
            Uncheck any category you don&apos;t want in-app or push alerts for.
          </small>
          <label className="privacy-row">
            <span>
              <strong>Likes on my posts</strong>
              <small>When peers like your discussions</small>
            </span>
            <input type="checkbox" checked={notifPrefs.likes !== false} disabled={saving} onChange={() => toggleNotifPref('likes')} data-testid="notif-pref-likes" />
          </label>
          <label className="privacy-row">
            <span>
              <strong>Comments &amp; replies</strong>
              <small>When someone comments on your post or replies to you</small>
            </span>
            <input type="checkbox" checked={notifPrefs.comments !== false} disabled={saving} onChange={() => toggleNotifPref('comments')} data-testid="notif-pref-comments" />
          </label>
          <label className="privacy-row">
            <span>
              <strong>Re-Links</strong>
              <small>When peers reshare your posts</small>
            </span>
            <input type="checkbox" checked={notifPrefs.relinks !== false} disabled={saving} onChange={() => toggleNotifPref('relinks')} data-testid="notif-pref-relinks" />
          </label>
          <label className="privacy-row">
            <span>
              <strong>New followers</strong>
              <small>When someone starts following you</small>
            </span>
            <input type="checkbox" checked={notifPrefs.follows !== false} disabled={saving} onChange={() => toggleNotifPref('follows')} data-testid="notif-pref-follows" />
          </label>
          <label className="privacy-row">
            <span>
              <strong>PANS announcements</strong>
              <small>Official circulars and faculty broadcasts</small>
            </span>
            <input type="checkbox" checked={notifPrefs.announcements !== false} disabled={saving} onChange={() => toggleNotifPref('announcements')} data-testid="notif-pref-announcements" />
          </label>
          <label className="privacy-row">
            <span>
              <strong>Materials Vault activity</strong>
              <small>Downloads and helpful votes on materials you uploaded</small>
            </span>
            <input type="checkbox" checked={notifPrefs.materials !== false} disabled={saving} onChange={() => toggleNotifPref('materials')} data-testid="notif-pref-materials" />
          </label>
        </div>

        <div className="privacy-row" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <span>
            <strong>Install BD-Pharm App</strong>
            <small>
              {isInstalled
                ? 'Installed on this device'
                : installPrompt
                ? 'Add BD-Pharm to your home screen for quick app access'
                : isIos
                ? 'On iPhone/iPad Safari: tap Share → Add to Home Screen'
                : 'Open browser menu → Install app / Add to Home Screen'}
            </small>
          </span>
          {!isInstalled && installPrompt && (
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={handleInstallApp}
              data-testid="install-pwa-btn"
            >
              <Download size={14} />
              <span>Install App</span>
            </button>
          )}
        </div>

        {(safetyList.blocked.length > 0 || safetyList.muted.length > 0) && (
          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <strong style={{ fontSize: '0.84rem' }}>Blocked &amp; Muted Accounts</strong>
            {safetyList.blocked.map((u) => (
              <div key={`b-${u._id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                <span>{u.fullName} <small style={{ color: 'var(--danger)' }}>(Blocked)</small></span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={async () => {
                    await toggleBlockUser(token, u._id).catch(() => {});
                    setSafetyList((prev) => ({ ...prev, blocked: prev.blocked.filter((x) => x._id !== u._id) }));
                  }}
                >
                  Unblock
                </button>
              </div>
            ))}
            {safetyList.muted.map((u) => (
              <div key={`m-${u._id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                <span>{u.fullName} <small style={{ color: 'var(--accent)' }}>(Muted)</small></span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={async () => {
                    await toggleMuteUser(token, u._id).catch(() => {});
                    setSafetyList((prev) => ({ ...prev, muted: prev.muted.filter((x) => x._id !== u._id) }));
                  }}
                >
                  Unmute
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
