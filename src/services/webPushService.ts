import { getApp } from 'firebase/app';
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from 'firebase/messaging';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { db, auth } from '../firebase';

export interface WebPushPublicConfig {
  enabled: boolean;
  vapidKey: string;
  updatedAt?: string;
}

export interface WebPushSubscriptionRecord {
  id: string;
  token: string;
  userId: string;
  email: string;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
}

const PUBLIC_CONFIG_DOC = 'fcm_web_push_public';
const TOKENS_COLLECTION = 'fcm_tokens';

function hashTokenShort(token: string): string {
  let h = 0;
  for (let i = 0; i < token.length; i++) {
    h = (Math.imul(31, h) + token.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(36).slice(0, 10);
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Safari PWA';
  if (/Android/i.test(ua)) return 'Android Chrome';
  if (/Edg\//i.test(ua)) return 'Desktop Edge';
  if (/Chrome\//i.test(ua)) return 'Desktop Chrome';
  if (/Firefox\//i.test(ua)) return 'Desktop Firefox';
  if (/Safari\//i.test(ua)) return 'Desktop Safari';
  return 'Web Browser';
}

export async function getWebPushPublicConfig(): Promise<WebPushPublicConfig> {
  try {
    const snap = await getDoc(doc(db, 'system_settings', PUBLIC_CONFIG_DOC));
    if (snap.exists()) {
      const data = snap.data() as Partial<WebPushPublicConfig>;
      return {
        enabled: Boolean(data.enabled),
        vapidKey: (data.vapidKey || '').trim(),
        updatedAt: data.updatedAt,
      };
    }
  } catch {
    // Fallback to env if Firestore unavailable
  }
  const envVapid = (import.meta as any)?.env?.VITE_FIREBASE_VAPID_KEY || '';
  return {
    enabled: Boolean(envVapid),
    vapidKey: String(envVapid).trim(),
  };
}

export async function saveWebPushPublicConfig(cfg: WebPushPublicConfig): Promise<void> {
  await setDoc(
    doc(db, 'system_settings', PUBLIC_CONFIG_DOC),
    {
      enabled: Boolean(cfg.enabled),
      vapidKey: (cfg.vapidKey || '').trim(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function checkWebPushSupport(): Promise<{
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  reason?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      permission: 'unsupported',
      reason: 'This browser does not support Web Push notifications.',
    };
  }
  const fcmSupported = await isSupported().catch(() => false);
  if (!fcmSupported) {
    return {
      supported: false,
      permission: Notification.permission,
      reason: 'Firebase Cloud Messaging requires HTTPS (or localhost) and a modern browser (on iOS, add to Home Screen first).',
    };
  }
  return { supported: true, permission: Notification.permission };
}

export async function enableWebPushForCurrentUser(
  overrideVapidKey?: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  const support = await checkWebPushSupport();
  if (!support.supported) {
    return { success: false, error: support.reason || 'Web Push not supported on this browser.' };
  }

  const pubCfg = await getWebPushPublicConfig();
  const vapidKey = (overrideVapidKey || pubCfg.vapidKey || '').trim();
  if (!vapidKey) {
    return {
      success: false,
      error: 'Web Push VAPID Public Key is not configured yet. Generate a Web Push key pair in Firebase Console → Cloud Messaging and paste it in Gateway Settings.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      success: false,
      error: permission === 'denied'
        ? 'Browser notifications are blocked for this site. Allow notifications in your browser address bar settings.'
        : 'Notification permission was dismissed.',
    };
  }

  try {
    const appApiKey = (getApp().options.apiKey || '').trim();
    const swUrl = appApiKey
      ? `/firebase-messaging-sw.js?apiKey=${encodeURIComponent(appApiKey)}`
      : '/firebase-messaging-sw.js';
    const swReg = await navigator.serviceWorker.register(swUrl);
    await navigator.serviceWorker.ready;
    const messaging = getMessaging(getApp());
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      return { success: false, error: 'Could not retrieve an FCM registration token from this browser.' };
    }

    const uid = auth.currentUser?.uid;
    if (uid) {
      const tokenDocId = `${uid}_${hashTokenShort(token)}`;
      await setDoc(
        doc(db, TOKENS_COLLECTION, tokenDocId),
        {
          id: tokenDocId,
          token,
          userId: uid,
          email: auth.currentUser?.email || '',
          deviceLabel: getDeviceLabel(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      try {
        localStorage.setItem('cft_fcm_token_doc_id', tokenDocId);
        localStorage.setItem('cft_fcm_token', token);
      } catch {
        // ignore
      }
    }

    return { success: true, token };
  } catch (err: any) {
    console.error('Failed to enable Web Push:', err);
    return {
      success: false,
      error: err?.message || 'Failed to register Web Push token with Firebase.',
    };
  }
}

export async function disableWebPushForCurrentUser(): Promise<{ success: boolean; error?: string }> {
  try {
    const fcmSupported = await isSupported().catch(() => false);
    if (fcmSupported) {
      const messaging = getMessaging(getApp());
      await deleteToken(messaging).catch(() => {});
    }
    const tokenDocId = localStorage.getItem('cft_fcm_token_doc_id');
    if (tokenDocId && auth.currentUser) {
      await deleteDoc(doc(db, TOKENS_COLLECTION, tokenDocId)).catch(() => {});
    }
    localStorage.removeItem('cft_fcm_token_doc_id');
    localStorage.removeItem('cft_fcm_token');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to disable Web Push.' };
  }
}

export async function showLocalBrowserTestNotification(
  title = 'CommunityFoodTrucks.com',
  body = 'Browser Push Notifications are active on this device!'
): Promise<{ success: boolean; error?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { success: false, error: 'Notifications are not supported in this browser.' };
  }
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') {
    return { success: false, error: 'Please allow notifications in your browser to preview push alerts.' };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: '/cartoon_food_trucks_map.svg',
        data: { url: '/admin?tab=messaging-gateway' },
      });
    } else {
      new Notification(title, { body, icon: '/cartoon_food_trucks_map.svg' });
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to display browser notification.' };
  }
}

export async function sendServerWebPush(params: {
  token: string;
  title: string;
  body: string;
  url?: string;
  serviceAccountJson?: string;
}): Promise<{ success: boolean; message?: string; messageId?: string; error?: string; guidance?: string }> {
  try {
    const res = await fetch('/api/messaging/send-web-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data.success),
      message: data.message,
      messageId: data.messageId,
      error: data.error,
      guidance: data.guidance,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error calling Web Push endpoint.' };
  }
}

export async function listRegisteredPushDevices(): Promise<WebPushSubscriptionRecord[]> {
  try {
    const snap = await getDocs(collection(db, TOKENS_COLLECTION));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as WebPushSubscriptionRecord[];
  } catch {
    return [];
  }
}

export function attachForegroundPushListener(
  onNotify?: (payload: { title: string; body: string; url?: string }) => void
): () => void {
  let unsub: (() => void) | null = null;
  isSupported()
    .then((supported) => {
      if (!supported) return;
      const messaging = getMessaging(getApp());
      unsub = onMessage(messaging, (payload) => {
        const title = payload?.notification?.title || payload?.data?.title || 'Community Food Trucks';
        const body = payload?.notification?.body || payload?.data?.body || '';
        const url = payload?.fcmOptions?.link || payload?.data?.url || '/';
        if (onNotify) onNotify({ title, body, url });
      });
    })
    .catch(() => {});
  return () => {
    if (unsub) unsub();
  };
}
