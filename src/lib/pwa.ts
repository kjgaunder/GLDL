// The GLDL phone app (Dec 2026): install the site to a home screen, and alerts on this device. The service worker
// (public/sw.js) is registered on the live site only, never in the preview or while developing.
import { useEffect, useState } from 'react';
import { isFixtureMode } from './fixtures';

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: InstallPrompt | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const ping = () => listeners.forEach((f) => f());

/** Call once at start: catches the browser's install offer and registers the service worker. */
export function startPwa() {
  if (typeof window === 'undefined') return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPrompt; ping(); });
  addEventListener('appinstalled', () => { deferred = null; installedNow = true; ping(); });
  if (swAllowed()) addEventListener('load', () => { void navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
const swAllowed = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD && !isFixtureMode() && (location.protocol === 'https:' || location.hostname === 'localhost');

export const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; } };
export const isIOS = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** Install state for buttons: the browser's own offer when it has one, otherwise what to tell the person. */
export function useInstall() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return {
    standalone: isStandalone(), installedNow, ios: isIOS(), canPrompt: !!deferred,
    install: async () => { if (!deferred) return false; const d = deferred; deferred = null; ping(); await d.prompt(); return (await d.userChoice).outcome === 'accepted'; },
  };
}

/** Show a notification on this device: through the service worker when there is one (Android needs that), else directly. */
export async function notify(title: string, opts: NotificationOptions) {
  try { const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined; if (reg) { await reg.showNotification(title, opts); return; } } catch { /* fall through */ }
  try { new Notification(title, opts); } catch { /* some browsers only allow notifications from an installed app */ }
}

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64uToBytes = (s: string) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
const bytesToB64u = (b: ArrayBuffer | null) => (b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '');

async function registration() {
  if (!('serviceWorker' in navigator)) throw new Error('This browser can’t get alerts.');
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) return reg;
  if (!swAllowed()) throw new Error('Alerts work on the league site (gldl.netlify.app), not in a preview.');
  await navigator.serviceWorker.register('./sw.js');
  return navigator.serviceWorker.ready;
}
/** This device's alert subscription, if it has one. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  try { const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined; return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; }
}
/** Ask for permission and sign this device up for alerts with the league's public alert key. */
export async function subscribe(publicKey: string) {
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked for this site. Allow them in the browser’s site settings, then try again.' : 'Alerts need your permission to turn on.');
  const reg = await registration();
  const key = b64uToBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // a subscription made with an older league key can't receive alerts any more: replace it
  if (sub && bytesToB64u(sub.options.applicationServerKey ?? null) !== bytesToB64u(key.buffer as ArrayBuffer)) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return { endpoint: sub.endpoint, p256dh: bytesToB64u(sub.getKey('p256dh')), auth: bytesToB64u(sub.getKey('auth')), sub };
}
