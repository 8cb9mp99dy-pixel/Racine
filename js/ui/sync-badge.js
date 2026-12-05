// Sync status: the chip at the bottom of the sidebar, and the banner shown
// above every screen when sync needs a decision or has stopped working.

import { cls, html, on, onClick } from './core.js';
import { cloudDoc } from '../store.js';
import { difference } from '../lib/sync-logic.js';
import { errorMessage, isPending, keepLocal, loadConfig, mergeBoth, syncNow, syncState, useCloud } from '../sync.js';
import { timeAgo } from '../lib/dates.js';

/** "just now", "4 min ago", "2 h ago", then days. */
export function since(iso) {
  if (!iso) return '—';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return timeAgo(iso);
}

/** 'local' | 'conflict' | 'offline' | 'sending' | 'synced' | 'checking' */
export function syncStatus() {
  if (!loadConfig()) return 'local';
  if (syncState.conflict) return 'conflict';
  if (syncState.lastError && syncState.failures > 0) return 'offline';
  if (isPending()) return 'sending';
  return syncState.lastSuccessAt ? 'synced' : 'checking';
}

const LABELS = {
  local: 'On this device only',
  conflict: 'Sync paused — choose',
  offline: 'Offline — saved here',
  sending: 'Sending…',
  synced: 'Synced',
  checking: 'Checking…',
};

export function SyncBadge() {
  const status = syncStatus();
  const title = syncState.lastSuccessAt ? `Last synced ${since(syncState.lastSuccessAt)}` : LABELS[status];
  return html`<button type="button" title="${title}" ${onClick('sync.details')} class="${cls(
    'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs',
    status === 'conflict' || status === 'offline' ? 'border-alert/40 text-alert' : 'border-line text-muted',
  )}">
    <span class="${cls(
      'h-1.5 w-1.5 rounded-full',
      status === 'synced' ? 'bg-ok' : status === 'local' ? 'bg-line' : status === 'sending' || status === 'checking' ? 'bg-warn' : 'bg-alert',
    )}"></span>
    ${LABELS[status]}
  </button>`;
}

on('sync.details', async () => {
  const { openReviewSettings } = await import('../screens/review.js');
  openReviewSettings();
});
on('sync.useCloud', () => useCloud());
on('sync.keepLocal', () => keepLocal());
on('sync.merge', () => mergeBoth());
on('sync.retry', () => syncNow());

const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** What each choice keeps, so it is never a blind pick. */
export function ConflictChoices() {
  const c = syncState.conflict;
  if (!c) return '';
  const d = difference(cloudDoc(), c.serverData);
  const intro =
    c.reason === 'shrink'
      ? 'This device was about to send a copy missing most of what the cloud holds. Nothing has been sent.'
      : c.reason === 'unverified'
        ? 'This device and the cloud both hold data, and they are different.'
        : 'Changes were made here and on another device before they could sync. Nothing has been overwritten.';
  return html`<div class="space-y-2.5">
    <p class="text-xs leading-relaxed text-muted">${intro}</p>
    <p class="text-xs leading-relaxed">
      This device: ${people(d.here)}, ${d.onlyHere} only here.<br>
      Cloud: ${people(d.there)}, ${d.onlyThere} only there.
    </p>
    <div class="flex flex-wrap gap-2">
      <button type="button" ${onClick('sync.merge')} class="rounded-lg bg-ink px-3 py-2 text-xs font-medium text-page">Keep both (merge)</button>
      <button type="button" ${onClick('sync.useCloud')} class="rounded-lg border border-line px-3 py-2 text-xs">Use the cloud's</button>
      <button type="button" ${onClick('sync.keepLocal')} class="rounded-lg border border-line px-3 py-2 text-xs">Keep this device's</button>
    </div>
    <p class="text-2xs leading-relaxed text-muted">
      Keep both: everyone from both copies; someone edited on both keeps the newer edit. The other two
      choices replace one copy with the other on every device.
    </p>
  </div>`;
}

/** Above every screen while sync waits for a choice or keeps failing with edits unsent. */
export function SyncBanner() {
  if (!loadConfig()) return '';
  if (syncState.conflict) {
    return html`<div class="mb-4 rounded-xl border border-alert/40 bg-alert/10 p-3.5" role="alert">
      <div class="mb-1.5 text-sm font-medium">Sync is paused until you choose</div>
      ${ConflictChoices()}
    </div>`;
  }
  if (isPending() && syncState.failures >= 3 && syncState.lastError?.kind !== 'network') {
    return html`<div class="mb-4 rounded-xl border border-alert/40 bg-alert/10 p-3.5 text-sm" role="alert">
      <div class="font-medium">Sync isn't working on this device</div>
      <p class="mt-1 text-xs leading-relaxed text-muted">Your changes are saved here, not sent yet. ${errorMessage(syncState.lastError)}</p>
      <button type="button" ${onClick('sync.retry')} class="mt-2.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-page">Try again</button>
    </div>`;
  }
  return '';
}
