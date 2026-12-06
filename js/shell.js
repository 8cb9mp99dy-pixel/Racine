// The app frame: sidebar on desktop, tab bar on phones, the current tab,
// the stack of sheets and the command palette (port of App.tsx,
// SideNav.tsx and BottomTabBar.tsx).

import { cls, html, on, onClick } from './ui/core.js';
import { Icon, Logo } from './ui/components.js';
import { nav, push, setPaletteOpen, setTab } from './ui/nav.js';
import { contacts, inboxContacts } from './selectors.js';
import { storageError } from './store.js';
import { SyncBadge, SyncBanner } from './ui/sync-badge.js';
import { stopAllVoice } from './ui/voice-note.js';
import { MapScreen } from './screens/map.js';
import { TodayScreen } from './screens/today.js';
import { ContactsScreen } from './screens/people.js';
import { NetworkScreen } from './screens/network.js';
import { ReviewScreen } from './screens/review.js';
import { ContactDetail } from './sheets/contact-detail.js';
import { ContactForm } from './sheets/contact-form.js';
import { QuickCapture } from './sheets/quick-capture.js';
import { LogInteraction } from './sheets/log-interaction.js';
import { PrepareMeeting } from './sheets/prepare-meeting.js';
import { CommandPalette } from './ui/palette.js';
import { InboxSheet } from './sheets/inbox.js';
import { SettingsSheet, openSettings } from './screens/settings.js';
import { globeLayout } from './lib/globe-layout.js';

// Globe first: the map is the home screen. Line icons only — no emoji.
const TABS = [
  { id: 'map', label: 'Globe', icon: 'globe', hint: 'Everyone, by place' },
  { id: 'today', label: 'Today', icon: 'sun', hint: 'What needs you' },
  { id: 'people', label: 'People', icon: 'people', hint: 'The full list' },
  { id: 'network', label: 'Network', icon: 'compass', hint: 'Pipeline and graph' },
  { id: 'review', label: 'Review', icon: 'chart', hint: 'How your network is doing' },
];

const SCREENS = {
  map: MapScreen,
  today: TodayScreen,
  people: ContactsScreen,
  network: NetworkScreen,
  review: ReviewScreen,
};

const OVERLAYS = {
  contact: ContactDetail,
  'edit-contact': ContactForm,
  capture: QuickCapture,
  log: LogInteraction,
  prepare: PrepareMeeting,
  inbox: InboxSheet,
  settings: SettingsSheet,
};

on('nav.tab', (_e, _el, tab) => {
  // Switching tab clears the sheets; a dictation must not outlive its sheet.
  stopAllVoice();
  setTab(tab);
});
on('nav.capture', () => push({ kind: 'capture' }));
// The logo always leads home: the globe, with every sheet closed.
on('nav.home', () => {
  stopAllVoice();
  setPaletteOpen(false);
  setTab('map');
});
on('nav.search', () => setPaletteOpen(true));
on('nav.settings', () => openSettings());
on('nav.inbox', () => push({ kind: 'inbox' }));

/** The way into the Inbox, shown only while someone is waiting there. */
function InboxLink(className = '') {
  const waiting = inboxContacts().length;
  if (!waiting) return '';
  return html`<button type="button" ${onClick('nav.inbox')} class="${cls('flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-xs transition-colors hover:bg-soft', className)}">
    ${Icon('inbox', { size: 15 })}
    <span class="flex-1">Inbox</span>
    <span class="rounded-full bg-ink px-1.5 text-2xs font-medium tabular-nums text-page">${waiting}</span>
  </button>`;
}

/** Desktop navigation. Hidden below lg, where the bottom tab bar takes over. */
function SideNav() {
  const count = contacts().length;
  // Layout B of the globe runs the map under the sidebar, which then floats as glass.
  const floating = nav.tab === 'map' && globeLayout() === 'immersive';
  return html`<aside class="${cls(
    'hidden w-60 shrink-0 flex-col px-4 py-6 lg:flex',
    floating ? 'glass fixed bottom-3 left-3 top-3 z-20 rounded-[1.4rem]' : 'sticky top-0 h-screen border-r border-line bg-surface',
  )}">
    <button type="button" ${onClick('nav.home')} aria-label="Racine — back to the globe" class="flex flex-col items-center px-2 text-center">
      ${Logo({ size: 72 })}
      <span class="mt-2 text-base font-semibold tracking-tight">Racine</span>
      <span class="mt-0.5 text-2xs text-muted">${count} ${count === 1 ? 'person' : 'people'}</span>
    </button>

    <button type="button" ${onClick('nav.search')} class="mt-5 flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-xs text-muted transition-colors hover:bg-soft">
      ${Icon('search', { size: 14 })}
      <span class="flex-1">Search</span>
      <kbd class="rounded border border-line px-1 text-2xs">⌘K</kbd>
    </button>

    <nav class="mt-4 flex flex-col gap-0.5">
      ${TABS.map((item) => {
        const active = nav.tab === item.id;
        return html`<button type="button" ${onClick('nav.tab', item.id)} class="${cls(
          'flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
          active ? 'bg-soft text-ink' : 'text-muted hover:bg-soft/70',
        )}">
          ${Icon(item.icon, { size: 18, strokeWidth: active ? 1.9 : 1.5 })}
          <span class="min-w-0 flex-1">
            <span class="${cls('block text-sm', active && 'font-medium')}">${item.label}</span>
            <span class="block truncate text-2xs text-muted">${item.hint}</span>
          </span>
        </button>`;
      })}
    </nav>

    <button type="button" ${onClick('nav.capture')} class="mt-6 flex items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2.5 text-sm font-medium text-page">
      ${Icon('plus', { size: 16, strokeWidth: 1.9 })}
      Add person
    </button>

    ${InboxLink('mt-3')}

    <div class="mt-auto flex items-center justify-between gap-2 px-1 pt-6">
      ${SyncBadge()}
      <button type="button" ${onClick('nav.settings')} aria-label="Settings" title="Settings" class="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-soft hover:text-ink">
        ${Icon('settings', { size: 18 })}
      </button>
    </div>
  </aside>`;
}

function BottomTabBar() {
  return html`<nav class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden" style="padding-bottom: env(safe-area-inset-bottom)">
    <div class="mx-auto flex max-w-lg">
      ${TABS.map((t) => {
        const active = nav.tab === t.id;
        return html`<button type="button" ${onClick('nav.tab', t.id)} class="${cls(
          'flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] tracking-wide transition-colors',
          active ? 'text-ink' : 'text-muted',
        )}">
          ${Icon(t.icon, { size: 21, strokeWidth: active ? 1.9 : 1.4 })}
          <span class="${active ? 'font-semibold' : 'font-medium'}">${t.label}</span>
        </button>`;
      })}
    </div>
  </nav>`;
}

on('storage.export', async () => {
  const { downloadBackup } = await import('./store.js');
  downloadBackup();
});

/** Shown on every screen while the last save failed — Trackr lost edits silently here. */
function StorageBanner() {
  if (!storageError) return '';
  return html`<div class="mb-4 rounded-xl border border-alert/40 bg-alert/10 p-3.5 text-sm" role="alert">
    <div class="font-medium">Your last change could not be saved on this device</div>
    <p class="mt-1 text-xs leading-relaxed text-muted">The browser's storage is full or blocked. Nothing is lost while this page stays open — export a backup now to be safe.</p>
    <button type="button" ${onClick('storage.export')} class="mt-2.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-page">Export a backup</button>
  </div>`;
}

function MobileInbox(onMap) {
  const waiting = inboxContacts().length;
  if (!waiting) return '';
  return html`<button type="button" ${onClick('nav.inbox')} aria-label="Inbox, ${waiting} waiting" class="${cls('relative flex h-10 w-10 items-center justify-center rounded-full text-muted active:bg-soft', onMap && 'glass')}">
    ${Icon('inbox', { size: 21 })}
    <span class="absolute right-0.5 top-0.5 min-w-[1.1rem] rounded-full bg-ink px-1 text-center text-[10px] font-semibold leading-[1.1rem] tabular-nums text-page">${waiting > 99 ? '99+' : waiting}</span>
  </button>`;
}

export function App() {
  const Screen = SCREENS[nav.tab] ?? MapScreen;
  // The globe is a fixed layer behind the page: the header and banners sit above it.
  const onMap = nav.tab === 'map';
  return html`<div class="min-h-screen lg:flex">
    ${SideNav()}
    <main class="mx-auto w-full max-w-lg px-3 pb-24 lg:mx-0 lg:max-w-none lg:flex-1 lg:px-10 lg:pb-12 lg:pt-9" style="padding-top: max(env(safe-area-inset-top), 0.75rem)">
      <div class="relative z-20 mb-3 grid grid-cols-[1fr_auto_1fr] items-center lg:hidden">
        <div>${MobileInbox(onMap)}</div>
        <button type="button" ${onClick('nav.home')} aria-label="Racine — back to the globe">${Logo({ size: 44, title: 'Racine' })}</button>
        <div class="flex justify-end">
          <button type="button" ${onClick('nav.settings')} aria-label="Settings" class="${cls('flex h-10 w-10 items-center justify-center rounded-full text-muted active:bg-soft', onMap && 'glass')}">
            ${Icon('settings', { size: 21 })}
          </button>
        </div>
      </div>
      <div class="${cls('mx-auto w-full', onMap ? 'lg:max-w-none' : 'lg:max-w-6xl')}">
        <div class="relative z-20">${StorageBanner()}${SyncBanner()}</div>
        ${Screen()}
      </div>
    </main>
    ${BottomTabBar()}
    ${nav.overlays.map((overlay) => OVERLAYS[overlay.kind](overlay))}
    ${nav.paletteOpen ? CommandPalette() : ''}
  </div>`;
}
