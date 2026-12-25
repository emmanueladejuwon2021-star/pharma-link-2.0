import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, Bell, BellOff, Download } from 'lucide-react';
import { updateMyProfile } from '../api/profile';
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

export default function PrivacySettingsCard({ profile, token, onUpdated }) {
  const [privacy, setPrivacy] = useState({ ...DEFAULT_PRIVACY, ...(profile?.privacy || {}) });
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
    if (!pushSupported) return;
    getCurrentPushSubscription().then((sub) => setPushSubscribed(Boolean(sub)));
  }, [pushSupported]);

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
      </div>
    </section>
  );
}
