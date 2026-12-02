/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface ReminderSettings {
  enabled: boolean;
  time: string; // "HH:mm" (24h)
  lastNotifiedDate: string; // "YYYY-MM-DD"
  message?: string;
}

export interface AppNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  vibrate?: number[];
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  time: '20:30',
  lastNotifiedDate: '',
  message: 'Hai registrato le spese di oggi? Tieni aggiornato il tuo bilancio in pochi secondi.',
};

const STORAGE_KEY = 'myfinance_reminder_settings_v1';
let nativeNotifPermissionCache: NotificationPermission = 'default';
let nativeChannelInitialized = false;

function isCapacitorNativeApp(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isLocalFileContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNativeApp()) return false;
  const proto = window.location?.protocol || '';
  if (proto === 'file:' || proto === 'content:') return true;
  if (window.isSecureContext === false) return true;
  return false;
}

export function isNotificationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNativeApp()) return true;
  if (isLocalFileContext()) return false;
  return 'Notification' in window;
}

export function isServiceWorkerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !isCapacitorNativeApp() &&
    !isLocalFileContext() &&
    window.location?.protocol?.startsWith('http') &&
    'serviceWorker' in navigator
  );
}

export async function refreshNativeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isCapacitorNativeApp()) {
    return getNotificationPermission();
  }
  try {
    const status = await LocalNotifications.checkPermissions();
    nativeNotifPermissionCache =
      status.display === 'granted' ? 'granted' : status.display === 'denied' ? 'denied' : 'default';
    return nativeNotifPermissionCache;
  } catch {
    return 'unsupported';
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  if (isCapacitorNativeApp()) return nativeNotifPermissionCache;
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  if (isCapacitorNativeApp()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      nativeNotifPermissionCache =
        res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'default';
      return nativeNotifPermissionCache;
    } catch {
      return 'unsupported';
    }
  }
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch (err) {
    console.warn('Errore durante la richiesta permessi notifiche:', err);
    try {
      return Notification.permission;
    } catch {
      return 'unsupported';
    }
  }
}

export function getStoredReminderSettings(): ReminderSettings {
  if (typeof window === 'undefined') return DEFAULT_REMINDER_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER_SETTINGS;
    return { ...DEFAULT_REMINDER_SETTINGS, ...JSON.parse(raw) };
  } catch (err) {
    console.error('Errore lettura impostazioni notifiche:', err);
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export function saveStoredReminderSettings(settings: ReminderSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Errore salvataggio impostazioni notifiche:', err);
  }
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateMsUntilTime(timeStr: string): number {
  const [hoursStr, minutesStr] = timeStr.split(':');
  const targetHour = parseInt(hoursStr, 10) || 20;
  const targetMinute = parseInt(minutesStr, 10) || 30;

  const now = new Date();
  const target = new Date();
  target.setHours(targetHour, targetMinute, 0, 0);

  // If time has already passed today, schedule for tomorrow
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }

  return target.getTime() - now.getTime();
}

async function resolveActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!isServiceWorkerSupported()) return undefined;
  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await Promise.race([
        navigator.serviceWorker.register('/sw.js', { scope: '/' }),
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
      ]);
    }
    if (reg && !reg.active) {
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
      ]);
      reg = (await navigator.serviceWorker.getRegistration()) || reg;
    }
    return reg;
  } catch {
    return undefined;
  }
}

async function sendNativeCapacitorNotification(title: string, body: string): Promise<boolean> {
  try {
    let current = await refreshNativeNotificationPermission();
    if (current === 'default') {
      current = await requestNotificationPermission();
    }
    if (current !== 'granted') return false;

    if (!nativeChannelInitialized) {
      try {
        await LocalNotifications.createChannel({
          id: 'myfinance_alerts',
          name: 'MyFinance Pro Scadenze & Promemoria',
          description: 'Notifiche scadenzario e promemoria spese',
          importance: 4,
          vibration: true,
        });
      } catch {
        // Channel creation is Android 8+ only
      }
      nativeChannelInitialized = true;
    }

    const notifId = Math.floor(100000 + Math.random() * 900000);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title,
          body,
          channelId: 'myfinance_alerts',
          schedule: { at: new Date(Date.now() + 250) },
        },
      ],
    });
    return true;
  } catch (err) {
    console.warn('Capacitor LocalNotifications error:', err);
    return false;
  }
}

/**
 * Triggers a notification via Capacitor LocalNotifications on Android native,
 * Service Worker registration on Web/PWA, or Window Notification fallback.
 */
export async function sendLocalPushNotification(
  title: string,
  options?: AppNotificationOptions
): Promise<boolean> {
  if (!isNotificationSupported()) {
    return false;
  }

  if (isCapacitorNativeApp()) {
    return sendNativeCapacitorNotification(title, options?.body || '');
  }

  // Ensure permission
  let permission: NotificationPermission | 'unsupported' = getNotificationPermission();
  if (permission === 'default') {
    permission = await requestNotificationPermission();
  }

  if (permission !== 'granted') {
    return false;
  }

  const notificationOptions: AppNotificationOptions = {
    icon: '/pwa-192x192.png',
    badge: '/icon.svg',
    tag: 'daily-expense-reminder',
    renotify: true,
    requireInteraction: false,
    ...options,
  };

  // Try Service Worker registration first (required for PWAs on Android Chrome), never hang if absent
  const reg = await resolveActiveServiceWorkerRegistration();
  if (reg && 'showNotification' in reg) {
    try {
      await reg.showNotification(title, notificationOptions as NotificationOptions);
      return true;
    } catch (swErr) {
      console.warn('Service Worker showNotification non riuscito, fallback a new Notification:', swErr);
    }
  }

  // Fallback to Window Notification API (works on Desktop Chrome/Firefox/Edge/Safari even without SW)
  try {
    new Notification(title, notificationOptions as NotificationOptions);
    return true;
  } catch (notifErr) {
    console.warn('new Notification() fallback error:', notifErr);
    return false;
  }
}

/**
 * Sends the daily expense reminder
 */
export async function sendDailyExpenseReminder(customMessage?: string): Promise<boolean> {
  const body =
    customMessage ||
    'Hai registrato tutte le spese di oggi? Bastano 30 secondi per mantenere il tuo budget sempre in ordine!';

  return sendLocalPushNotification('MyFinance Pro 💸 Promemoria Spese', {
    body,
    icon: '/pwa-192x192.png',
    badge: '/icon.svg',
    tag: 'myfinance-daily-reminder',
    renotify: true,
  });
}
