import { getApiConfig } from './config';

export interface PushSupportInfo {
  supported: boolean;
  iosNeedsInstall: boolean;
  vapidConfigured: boolean;
  permission: NotificationPermission | 'unsupported';
}

export interface PushActionResult {
  ok: boolean;
  message: string;
}

function getVapidPublicKey(): string {
  return String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
}

function isIosDevice(): boolean {
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPad|iPhone|iPod/.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOs;
}

function isStandaloneMode(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(nav.standalone) || window.matchMedia('(display-mode: standalone)').matches;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getPushSupport(): PushSupportInfo {
  const iosNeedsInstall = isIosDevice() && !isStandaloneMode();
  const hasApis =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  return {
    supported: hasApis && !iosNeedsInstall,
    iosNeedsInstall,
    vapidConfigured: Boolean(getVapidPublicKey()),
    permission: hasApis ? Notification.permission : 'unsupported',
  };
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  const info = getPushSupport();
  if (!info.supported) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function postPushAction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const cfg = getApiConfig();
  if (!cfg.url) {
    throw new Error('Configure d’abord ton URL Apps Script dans Réglages.');
  }
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({ token: cfg.token, ...body }),
  });
  if (!res.ok) {
    throw new Error(`Erreur HTTP (${res.status}) côté Apps Script.`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function subscribeToPush(): Promise<PushActionResult> {
  const info = getPushSupport();
  if (info.iosNeedsInstall) {
    return {
      ok: false,
      message: 'Ajoute d’abord Cadence à l’écran d’accueil iPhone via Safari → Partager.',
    };
  }
  if (!info.supported) {
    return { ok: false, message: 'Notifications push non supportées sur ce navigateur.' };
  }
  const vapidKey = getVapidPublicKey();
  if (!vapidKey) {
    return {
      ok: false,
      message: 'Clé VITE_VAPID_PUBLIC_KEY manquante sur Vercel.',
    };
  }
  if (!navigator.onLine) {
    return { ok: false, message: 'Connexion requise pour activer les notifications.' };
  }

  try {
    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

    if (permission !== 'granted') {
      return {
        ok: false,
        message: 'Autorisation refusée. Active-la dans Réglages iOS → Cadence.',
      };
    }

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const json = await postPushAction({
      action: 'push_subscribe',
      subscription: sub.toJSON(),
      userAgent: (navigator.userAgent || '').slice(0, 120),
    });

    if (!json.ok) {
      return {
        ok: false,
        message: String(json.error || 'Impossible d’enregistrer l’appareil.'),
      };
    }

    return { ok: true, message: 'Notifications activées sur cet appareil.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erreur lors de l’activation.',
    };
  }
}

export async function unsubscribeFromPush(): Promise<PushActionResult> {
  try {
    const sub = await getCurrentPushSubscription();
    if (!sub) {
      return { ok: true, message: 'Notifications déjà désactivées.' };
    }
    const endpoint = sub.endpoint;
    await sub.unsubscribe();

    if (navigator.onLine) {
      try {
        await postPushAction({ action: 'push_unsubscribe', endpoint });
      } catch {
        // Ignore server error; subscription will also be pruned on 410 Gone
      }
    }
    return { ok: true, message: 'Notifications désactivées sur cet appareil.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erreur lors de la désactivation.',
    };
  }
}

export async function sendTestPush(): Promise<PushActionResult> {
  if (!navigator.onLine) {
    return { ok: false, message: 'Connexion requise pour envoyer une notif test.' };
  }
  try {
    const json = await postPushAction({ action: 'push_test' });
    if (!json.ok) {
      return {
        ok: false,
        message: String(json.error || 'Échec de l’envoi de la notification test.'),
      };
    }
    const sent = Number(json.sent || 0);
    if (sent === 0) {
      return {
        ok: false,
        message: 'Aucun appareil joint. Vérifie que les notifications sont activées.',
      };
    }
    return { ok: true, message: `Notification test envoyée (${sent} appareil).` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erreur réseau lors du test.',
    };
  }
}
