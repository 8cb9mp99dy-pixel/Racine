import { db, withContactDefaults } from './db';
import { daysOverdue } from './logic/status';
import { todayYmd } from './dates';

/**
 * Local reminders for people you have not contacted in a while. There is no
 * push server: the app checks on open (and once an hour while it stays
 * open) and raises a system notification at most once a day, so it nudges
 * without ever becoming noise.
 */

export type NotifySettings = {
  enabled: boolean;
  /** Extra grace on top of each person's own rhythm, in days. */
  graceDays: number;
  /** Never fire more than once per this many days. */
  quietDays: number;
};

const SETTINGS_KEY = 'notify_settings';
const LAST_FIRED_KEY = 'notify_last_fired';

export const DEFAULT_NOTIFY: NotifySettings = { enabled: false, graceDays: 7, quietDays: 1 };

export async function getNotifySettings(): Promise<NotifySettings> {
  const row = await db.meta.get(SETTINGS_KEY);
  if (!row) return DEFAULT_NOTIFY;
  try {
    return { ...DEFAULT_NOTIFY, ...(JSON.parse(row.value) as Partial<NotifySettings>) };
  } catch {
    return DEFAULT_NOTIFY;
  }
}

export async function setNotifySettings(settings: NotifySettings): Promise<void> {
  await db.meta.put({ key: SETTINGS_KEY, value: JSON.stringify(settings) });
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

/** People whose cadence has been exceeded by more than the grace period. */
export async function overdueForNotification(graceDays: number): Promise<string[]> {
  const [contacts, interactions] = await Promise.all([
    db.contact.toArray(),
    db.interaction.toArray(),
  ]);
  const last = new Map<string, string>();
  const now = new Date().toISOString();
  for (const i of interactions) {
    if (i.deleted || i.planned || i.date > now) continue;
    const current = last.get(i.contact_id);
    if (!current || i.date > current) last.set(i.contact_id, i.date);
  }
  return contacts
    .filter((c) => !c.deleted)
    .map(withContactDefaults)
    .map((c) => ({ c, over: daysOverdue(c, last.get(c.id) ?? null) }))
    .filter((x) => x.over > graceDays)
    .sort((a, b) => b.over - a.over)
    .map((x) => x.c.nickname || x.c.first_name);
}

async function shouldFireToday(quietDays: number): Promise<boolean> {
  const row = await db.meta.get(LAST_FIRED_KEY);
  if (!row) return true;
  const daysSince = Math.floor(
    (Date.parse(`${todayYmd()}T00:00:00`) - Date.parse(`${row.value}T00:00:00`)) / 86_400_000,
  );
  return daysSince >= quietDays;
}

/** One check pass; returns true when a notification was actually shown. */
export async function checkAndNotify(): Promise<boolean> {
  const settings = await getNotifySettings();
  if (!settings.enabled) return false;
  if (notificationPermission() !== 'granted') return false;
  if (!(await shouldFireToday(settings.quietDays))) return false;

  const names = await overdueForNotification(settings.graceDays);
  if (names.length === 0) return false;

  const preview = names.slice(0, 3).join(', ');
  const body =
    names.length <= 3
      ? `It has been a while with ${preview}.`
      : `It has been a while with ${preview} and ${names.length - 3} more.`;

  new Notification('Racine', { body, tag: 'racine-overdue', icon: './icons/icon-192.png' });
  await db.meta.put({ key: LAST_FIRED_KEY, value: todayYmd() });
  return true;
}

/** Wires the check to app start, focus, and an hourly tick. */
export function startNotificationChecks(): () => void {
  const run = () => void checkAndNotify().catch(() => {});
  run();
  window.addEventListener('focus', run);
  const interval = setInterval(run, 60 * 60 * 1000);
  return () => {
    window.removeEventListener('focus', run);
    clearInterval(interval);
  };
}
