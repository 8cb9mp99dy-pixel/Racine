import { db, withContactDefaults } from './db.js';
import { daysOverdue, shouldNudge } from './logic/status.js';
import { daysUntilBirthday, todayYmd } from './dates.js';
const SETTINGS_KEY = 'notify_settings';
const LAST_FIRED_KEY = 'notify_last_fired';
export const DEFAULT_NOTIFY = { enabled: false, graceDays: 7, quietDays: 1 };
export async function getNotifySettings() {
    const row = await db.meta.get(SETTINGS_KEY);
    if (!row)
        return DEFAULT_NOTIFY;
    try {
        return { ...DEFAULT_NOTIFY, ...JSON.parse(row.value) };
    }
    catch {
        return DEFAULT_NOTIFY;
    }
}
export async function setNotifySettings(settings) {
    await db.meta.put({ key: SETTINGS_KEY, value: JSON.stringify(settings) });
}
export function notificationPermission() {
    if (typeof Notification === 'undefined')
        return 'unsupported';
    return Notification.permission;
}
export async function requestNotificationPermission() {
    if (typeof Notification === 'undefined')
        return 'unsupported';
    return Notification.requestPermission();
}
/**
 * What a notification would say right now. Anyone marked private or
 * sensitive is counted but never named — a notification is read on a lock
 * screen, by whoever happens to be looking at the phone.
 */
export async function buildDigest(graceDays) {
    const [contacts, interactions] = await Promise.all([
        db.contact.toArray(),
        db.interaction.toArray(),
    ]);
    const last = new Map();
    const now = new Date().toISOString();
    for (const i of interactions) {
        if (i.deleted || i.planned || i.date > now)
            continue;
        const current = last.get(i.contact_id);
        if (!current || i.date > current)
            last.set(i.contact_id, i.date);
    }
    const digest = {
        overdueNames: [],
        overdueHidden: 0,
        birthdayNames: [],
        birthdayHidden: 0,
    };
    const living = contacts
        .filter((c) => !c.deleted)
        .map(withContactDefaults)
        .filter((c) => !c.deceased);
    const overdue = living
        .filter((c) => shouldNudge(c, last.get(c.id) ?? null, graceDays))
        .map((c) => ({ c, over: daysOverdue(c, last.get(c.id) ?? null) }))
        .sort((a, b) => b.over - a.over);
    for (const { c } of overdue) {
        if (c.privacy === 'normal')
            digest.overdueNames.push(c.nickname || c.first_name);
        else
            digest.overdueHidden += 1;
    }
    for (const c of living) {
        if (!c.birthday || daysUntilBirthday(c.birthday) !== 0)
            continue;
        if (c.privacy === 'normal')
            digest.birthdayNames.push(c.nickname || c.first_name);
        else
            digest.birthdayHidden += 1;
    }
    return digest;
}
function listNames(names, hidden) {
    const shown = names.slice(0, 3);
    const extra = names.length - shown.length + hidden;
    if (shown.length === 0)
        return `${extra} ${extra === 1 ? 'person' : 'people'}`;
    return extra > 0 ? `${shown.join(', ')} and ${extra} more` : shown.join(', ');
}
export function digestBody(digest) {
    const parts = [];
    const birthdays = digest.birthdayNames.length + digest.birthdayHidden;
    if (birthdays > 0) {
        parts.push(`Birthday today: ${listNames(digest.birthdayNames, digest.birthdayHidden)}.`);
    }
    const overdue = digest.overdueNames.length + digest.overdueHidden;
    if (overdue > 0) {
        parts.push(`It has been a while with ${listNames(digest.overdueNames, digest.overdueHidden)}.`);
    }
    return parts.length > 0 ? parts.join(' ') : null;
}
async function shouldFireToday(quietDays) {
    const row = await db.meta.get(LAST_FIRED_KEY);
    if (!row)
        return true;
    const daysSince = Math.floor((Date.parse(`${todayYmd()}T00:00:00`) - Date.parse(`${row.value}T00:00:00`)) / 86_400_000);
    return daysSince >= quietDays;
}
/**
 * Show a system notification. An installed iPhone web app only supports
 * notifications through its service worker — `new Notification()` throws
 * there — so the worker is preferred whenever one is registered.
 */
async function show(title, body) {
    const options = { body, tag: 'racine-digest', icon: './icons/icon-192.png' };
    if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
            await registration.showNotification(title, options);
            return;
        }
    }
    new Notification(title, options);
}
/** One check pass; returns true when a notification was actually shown. */
export async function checkAndNotify() {
    const settings = await getNotifySettings();
    if (!settings.enabled)
        return false;
    if (notificationPermission() !== 'granted')
        return false;
    if (!(await shouldFireToday(settings.quietDays)))
        return false;
    const body = digestBody(await buildDigest(settings.graceDays));
    if (!body)
        return false;
    await show('Racine', body);
    await db.meta.put({ key: LAST_FIRED_KEY, value: todayYmd() });
    return true;
}
/** Wires the check to app start, focus, and an hourly tick. */
export function startNotificationChecks() {
    const run = () => void checkAndNotify().catch(() => { });
    run();
    window.addEventListener('focus', run);
    const interval = setInterval(run, 60 * 60 * 1000);
    return () => {
        window.removeEventListener('focus', run);
        clearInterval(interval);
    };
}
