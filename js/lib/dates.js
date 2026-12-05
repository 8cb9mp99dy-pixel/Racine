export function todayYmd() {
    return toYmd(new Date());
}
export function toYmd(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
export function daysBetween(fromIso, toIso) {
    const from = new Date(fromIso).getTime();
    const to = new Date(toIso).getTime();
    return Math.floor((to - from) / 86_400_000);
}
export function daysAgo(iso) {
    return daysBetween(iso, new Date().toISOString());
}
export function addDays(ymd, days) {
    const d = new Date(`${ymd}T12:00:00`);
    d.setDate(d.getDate() + days);
    return toYmd(d);
}
/** "3 days ago", "2 months ago", "today" */
export function timeAgo(iso) {
    const days = daysAgo(iso);
    if (days <= 0)
        return 'today';
    if (days === 1)
        return 'yesterday';
    if (days < 30)
        return `${days} days ago`;
    const months = Math.floor(days / 30);
    if (months < 12)
        return `${months} month${months > 1 ? 's' : ''} ago`;
    const years = Math.floor(days / 365);
    return `${years} year${years > 1 ? 's' : ''} ago`;
}
export function formatDate(isoOrYmd) {
    const d = new Date(isoOrYmd.length === 10 ? `${isoOrYmd}T12:00:00` : isoOrYmd);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
/**
 * Days until the next occurrence of a birthday ("YYYY-MM-DD" or "MM-DD"),
 * 0 = today. Returns null when unparseable.
 */
export function daysUntilBirthday(birthday, from = new Date()) {
    const m = birthday.match(/(\d{2})-(\d{2})$/);
    if (!m)
        return null;
    const month = Number(m[1]) - 1;
    const day = Number(m[2]);
    if (month < 0 || month > 11 || day < 1 || day > 31)
        return null;
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    let next = new Date(from.getFullYear(), month, day);
    if (next < base)
        next = new Date(from.getFullYear() + 1, month, day);
    return Math.round((next.getTime() - base.getTime()) / 86_400_000);
}
/** Age at next birthday, when the year is known. */
export function ageFromBirthday(birthday) {
    const m = birthday.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m)
        return null;
    const year = Number(m[1]);
    if (year < 1900)
        return null;
    const now = new Date();
    let age = now.getFullYear() - year;
    const passed = now.getMonth() + 1 > Number(m[2]) ||
        (now.getMonth() + 1 === Number(m[2]) && now.getDate() >= Number(m[3]));
    if (!passed)
        age -= 1;
    return age;
}
/**
 * Value for an <input type="datetime-local">, which wants local wall-clock
 * time. Slicing an ISO string gives UTC instead — two hours off in Paris in
 * summer, and every edit then saved the wrong time.
 */
export function toLocalInputValue(iso) {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${toYmd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** "YYYY-MM" in local time, for an ISO datetime or a plain YYYY-MM-DD date. */
export function localMonthKey(isoOrYmd) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd))
        return isoOrYmd.slice(0, 7);
    return toYmd(new Date(isoOrYmd)).slice(0, 7);
}
/** A birthday as people say it: "14 June 1994", or "14 June" when the year is unknown (stored as 1604, Apple's convention). */
export function formatBirthday(b) {
    if (/^1604-\d{2}-\d{2}$/.test(b))
        return new Date(`2000-${b.slice(5)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    return formatDate(b);
}
