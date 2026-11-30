import { Account, RecurringMovement, Transaction } from '../types/finance';
import { formatCurrency, formatDateEuropean, getAccountDisplayName } from './formatters';
import {
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
  sendLocalPushNotification,
} from './notifications';
import { Language } from './translations';

export interface AutoRecurringNotification {
  id: string;
  transactionId: string;
  ruleId?: string;
  pushEnabled?: boolean;
  type: 'EXPENSE' | 'INCOME';
  description: string;
  amount: number;
  account: string;
  currency?: string;
  category: string;
  dueDate: string;
  createdAt: string;
}

const PENDING_AUTO_NOTIFS_KEY = 'myfinance_auto_recurring_notifs_v1';
const AUTO_NOTIFS_ENABLED_KEY = 'myfinance_auto_recurring_notif_enabled_v1';
const MANUAL_DUE_PUSH_SENT_KEY = 'myfinance_manual_due_push_sent_v1';

export type BrowserNotifPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getPendingAutoRecurringNotifications(): AutoRecurringNotification[] {
  try {
    const raw = localStorage.getItem(PENDING_AUTO_NOTIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingAutoRecurringNotifications(
  items: AutoRecurringNotification[]
): void {
  try {
    localStorage.setItem(PENDING_AUTO_NOTIFS_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

export function getRecurringNotificationsEnabled(): boolean {
  try {
    const val = localStorage.getItem(AUTO_NOTIFS_ENABLED_KEY);
    if (val === null) return true;
    return val === 'true';
  } catch {
    return true;
  }
}

export function setRecurringNotificationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_NOTIFS_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getBrowserNotificationStatus(): BrowserNotifPermissionState {
  return getNotificationPermission() as BrowserNotifPermissionState;
}

export async function requestBrowserNotificationPermission(
  language: Language = 'it'
): Promise<BrowserNotifPermissionState> {
  if (!isNotificationSupported()) {
    return 'unsupported';
  }
  try {
    const permission = await requestNotificationPermission();
    if (permission === 'granted') {
      const title = 'MyFinance Pro';
      const body =
        language === 'de'
          ? 'Push-Benachrichtigungen auf dem Smartphone für Fälligkeiten aktiviert.'
          : language === 'en'
            ? 'Phone push notifications enabled for scheduled bills.'
            : 'Push sul telefono attivate per le scadenze dello scadenzario.';
      await sendLocalPushNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: 'myfinance-notif-enabled',
        vibrate: [120, 60, 120],
      });
    }
    return permission as BrowserNotifPermissionState;
  } catch {
    return 'unsupported';
  }
}

export async function sendTestRecurringPushNotification(
  language: Language = 'it'
): Promise<boolean> {
  const title =
    language === 'de'
      ? 'MyFinance Pro · Test-Benachrichtigung'
      : language === 'en'
        ? 'MyFinance Pro · Test Notification'
        : 'MyFinance Pro · Push di Prova';
  const body =
    language === 'de'
      ? 'Die Push-Benachrichtigungen für deinen Terminplaner funktionieren auf diesem Gerät!'
      : language === 'en'
        ? 'Scheduled bills push notifications are working properly on your phone!'
        : 'Le notifiche Push dello Scadenzario funzionano correttamente sul tuo telefono!';

  return sendLocalPushNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'myfinance-recurring-test-push',
    renotify: true,
    vibrate: [150, 80, 150],
  });
}

export function buildAutoRecurringNotificationsFromTransactions(
  generatedTransactions: Transaction[],
  accounts: Account[],
  recurringRules: RecurringMovement[] = []
): AutoRecurringNotification[] {
  const nowIso = new Date().toISOString();
  return generatedTransactions
    .filter((tx): tx is Transaction & { type: 'EXPENSE' | 'INCOME' } =>
      tx.type === 'EXPENSE' || tx.type === 'INCOME'
    )
    .map((tx) => {
      const matchedAcc = accounts.find(
        (a) => a.id === tx.account || a.name === tx.account
      );
      const matchedRule = recurringRules.find((r) => tx.id.startsWith(`auto_${r.id}_`));
      return {
        id: `notif_${tx.id}`,
        transactionId: tx.id,
        ruleId: matchedRule?.id,
        pushEnabled: matchedRule ? matchedRule.pushNotification !== false : true,
        type: tx.type,
        description: tx.description,
        amount: tx.amount,
        account: matchedAcc?.name || tx.account || '',
        currency: matchedAcc?.currency,
        category: tx.category,
        dueDate: tx.date,
        createdAt: nowIso,
      };
    });
}

export function getAutoRecurringToastMessage(
  items: AutoRecurringNotification[],
  accounts: Account[],
  language: Language
): string {
  if (items.length === 0) return '';

  if (items.length === 1) {
    const item = items[0];
    const accName = getAccountDisplayName(item.account, accounts);
    const sign = item.type === 'EXPENSE' ? '-' : '+';
    const amountFormatted = `${sign}${formatCurrency(item.amount, true, item.currency)}`;

    if (language === 'de') {
      return item.type === 'EXPENSE'
        ? `Du hast eine Ausgabe: "${item.description}" (${amountFormatted}) · ${accName}`
        : `Du hast eine Einnahme: "${item.description}" (${amountFormatted}) · ${accName}`;
    }
    if (language === 'en') {
      return item.type === 'EXPENSE'
        ? `You have an outgoing expense: "${item.description}" (${amountFormatted}) · ${accName}`
        : `You have an incoming entry: "${item.description}" (${amountFormatted}) · ${accName}`;
    }
    return item.type === 'EXPENSE'
      ? `Hai un movimento in uscita: "${item.description}" (${amountFormatted}) · ${accName}`
      : `Hai un movimento in entrata: "${item.description}" (${amountFormatted}) · ${accName}`;
  }

  const expensesCount = items.filter((i) => i.type === 'EXPENSE').length;
  const incomesCount = items.filter((i) => i.type === 'INCOME').length;

  if (language === 'de') {
    if (expensesCount > 0 && incomesCount > 0) {
      return `Terminplaner: ${expensesCount} Ausgabe(n) & ${incomesCount} Einnahme(n) automatisch gebucht`;
    }
    if (expensesCount > 0) {
      return `Terminplaner: ${expensesCount} Ausgaben automatisch gebucht`;
    }
    return `Terminplaner: ${incomesCount} Einnahmen automatisch gebucht`;
  }

  if (language === 'en') {
    if (expensesCount > 0 && incomesCount > 0) {
      return `Scheduler: ${expensesCount} outgoing & ${incomesCount} incoming entries auto-recorded`;
    }
    if (expensesCount > 0) {
      return `Scheduler: ${expensesCount} outgoing expenses auto-recorded`;
    }
    return `Scheduler: ${incomesCount} incoming entries auto-recorded`;
  }

  if (expensesCount > 0 && incomesCount > 0) {
    return `Scadenzario: ${expensesCount} in uscita e ${incomesCount} in entrata registrati`;
  }
  if (expensesCount > 0) {
    return `Scadenzario: ${expensesCount} movimenti in uscita registrati`;
  }
  return `Scadenzario: ${incomesCount} movimenti in entrata registrati`;
}

export async function dispatchBrowserRecurringNotifications(
  items: AutoRecurringNotification[],
  accounts: Account[],
  language: Language
): Promise<void> {
  const pushableItems = items.filter((item) => item.pushEnabled !== false);
  if (pushableItems.length === 0) return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // ignore vibration errors
  }

  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') return;

  for (const item of pushableItems.slice(0, 3)) {
    const accName = getAccountDisplayName(item.account, accounts);
    const sign = item.type === 'EXPENSE' ? '-' : '+';
    const amountFormatted = `${sign}${formatCurrency(item.amount, true, item.currency)}`;
    const formattedDate = formatDateEuropean(item.dueDate);

    const title =
      language === 'de'
        ? item.type === 'EXPENSE'
          ? 'Scadenzario: Ausgabe erfasst'
          : 'Scadenzario: Einnahme erfasst'
        : language === 'en'
          ? item.type === 'EXPENSE'
            ? 'Scheduler: Outgoing Expense Recorded'
            : 'Scheduler: Incoming Income Recorded'
          : item.type === 'EXPENSE'
            ? 'Scadenzario: Movimento in uscita registrato'
            : 'Scadenzario: Movimento in entrata registrato';

    const body =
      language === 'de'
        ? item.type === 'EXPENSE'
          ? `Du hast eine Ausgabe: ${item.description} (${amountFormatted}) auf ${accName} · ${formattedDate}`
          : `Du hast eine Einnahme: ${item.description} (${amountFormatted}) auf ${accName} · ${formattedDate}`
        : language === 'en'
          ? item.type === 'EXPENSE'
            ? `You have an outgoing expense: ${item.description} (${amountFormatted}) on ${accName} · ${formattedDate}`
            : `You have an incoming entry: ${item.description} (${amountFormatted}) on ${accName} · ${formattedDate}`
          : item.type === 'EXPENSE'
            ? `Hai un movimento in uscita: ${item.description} (${amountFormatted}) su ${accName} · ${formattedDate}`
            : `Hai un movimento in entrata: ${item.description} (${amountFormatted}) su ${accName} · ${formattedDate}`;

    await sendLocalPushNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: item.id,
      renotify: true,
      vibrate: [150, 80, 150],
    });
  }
}

export async function dispatchManualDuePushNotifications(
  dueRules: RecurringMovement[],
  accounts: Account[],
  language: Language
): Promise<void> {
  if (dueRules.length === 0) return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // ignore vibration errors
  }

  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') return;

  let sentMap: Record<string, string> = {};
  try {
    const raw = localStorage.getItem(MANUAL_DUE_PUSH_SENT_KEY);
    if (raw) sentMap = JSON.parse(raw) || {};
  } catch {
    sentMap = {};
  }

  let updated = false;
  for (const rule of dueRules.slice(0, 3)) {
    const dueKey = `${rule.id}_${rule.nextDueDate || ''}`;
    if (sentMap[rule.id] === dueKey) continue;

    const accName = getAccountDisplayName(rule.account, accounts);
    const sign = rule.type === 'EXPENSE' ? '-' : '+';
    const amountFormatted = `${sign}${formatCurrency(rule.amount, true)}`;
    const dueFormatted = rule.nextDueDate ? formatDateEuropean(rule.nextDueDate) : '';

    const title =
      language === 'de'
        ? 'Scadenzario: Fällige Erinnerung'
        : language === 'en'
          ? 'Scheduler: Bill Due Reminder'
          : 'Scadenzario: Scadenza in arrivo';
    const body =
      language === 'de'
        ? `${rule.description} (${amountFormatted}) auf ${accName} · ${dueFormatted}`
        : language === 'en'
          ? `${rule.description} (${amountFormatted}) on ${accName} · ${dueFormatted}`
          : `${rule.description} (${amountFormatted}) su ${accName} · ${dueFormatted}`;

    const ok = await sendLocalPushNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `due_${dueKey}`,
      renotify: true,
      vibrate: [150, 80, 150],
    });

    if (ok) {
      sentMap[rule.id] = dueKey;
      updated = true;
    }
  }

  if (updated) {
    try {
      localStorage.setItem(MANUAL_DUE_PUSH_SENT_KEY, JSON.stringify(sentMap));
    } catch {
      // ignore
    }
  }
}
