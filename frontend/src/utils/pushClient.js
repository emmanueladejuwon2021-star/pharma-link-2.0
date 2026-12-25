const API_BASE = '/api/push';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function fetchPushConfig() {
  const res = await fetch(`${API_BASE}/vapid-public-key`);
  if (!res.ok) return { configured: false, publicKey: null };
  return res.json();
}

export async function subscribeToPush(token) {
  if (!isPushSupported()) {
    throw new Error('This browser does not support push notifications.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was blocked. Allow notifications in browser settings.');
  }

  const cfg = await fetchPushConfig();
  if (!cfg?.configured || !cfg?.publicKey) {
    throw new Error('Push notifications are not configured on the server yet (VAPID keys missing).');
  }

  const reg = await navigator.serviceWorker.ready;
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(cfg.publicKey)
    });
  }

  const res = await fetch(`${API_BASE}/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ subscription })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Could not save push subscription.');
  }
  return { subscription, message: data.message };
}

export async function unsubscribeFromPush(token) {
  if (!isPushSupported()) return;
  const sub = await getCurrentPushSubscription();
  const endpoint = sub?.endpoint || '';
  if (sub) {
    await sub.unsubscribe().catch(() => {});
  }
  await fetch(`${API_BASE}/unsubscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ endpoint })
  }).catch(() => {});
}

export async function sendTestPushNotification(token) {
  const res = await fetch(`${API_BASE}/test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Could not send test notification.');
  }
  return data;
}
