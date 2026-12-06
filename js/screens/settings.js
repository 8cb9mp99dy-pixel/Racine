// Settings, in their own sheet (the gear in the header or the sidebar):
// a short menu, each line opening one page — appearance, profile, sync,
// import, export, reminders, privacy, maintenance. Overlay:
// { kind: 'settings', state: { page } }.

import { cls, html, on, onChange, onClick, onInput, onKeydown, raw, render } from '../ui/core.js';
import { Card, Field, GhostButton, Icon, PrimaryButton, Section, Segmented, Sheet, TagInput, inputCls } from '../ui/components.js';
import { nav, pop, push } from '../ui/nav.js';
import { archivedContacts, contacts as keptContacts, inboxContacts } from '../selectors.js';
import { deleteContact } from '../lib/api.js';
import { THEMES, setTheme, themeChoice } from '../lib/theme.js';
import {
  addInteractionType,
  interactionTypes,
  removeInteractionType,
  renameInteractionType,
  resetInteractionTypes,
} from '../lib/interaction-types.js';
import { INTERACTION_TYPES } from '../lib/labels.js';
import { SAMPLE_VCF } from '../lib/sample-contacts.js';
import { loadConfig } from '../sync.js';
import { syncStatus } from '../ui/sync-badge.js';
import { profile as storedProfile, strictLocal } from '../selectors.js';
import { applyBackup, downloadBackup, eraseLocalData, getMeta, liveCounts, parseBackup, undoLastImport } from '../store.js';
import { setProfile, setStrictLocal } from '../lib/settings.js';
import { db } from '../lib/db.js';
import { buildFullWorkbook, downloadBlob } from '../lib/export/workbook.js';
import { importVcards } from '../lib/vcard.js';
import { importLinkedIn } from '../lib/linkedin.js';
import { todayYmd } from '../lib/dates.js';
import { seedDemoData } from '../lib/demo.js';
import { CloudSyncCard, disconnectForStrictMode } from './settings-sync.js';
import {
  DEFAULT_NOTIFY,
  checkAndNotify,
  notificationPermission,
  requestNotificationPermission,
  setNotifySettings,
} from '../lib/notify.js';

const state = {
  /** Last outcome shown under the panel ("Spreadsheet downloaded." …). */
  status: null,
  excludePrivate: false,
};

function setStatus(text) {
  state.status = text;
  render();
}

/** Same read as getNotifySettings(), synchronously. */
function notifySettings() {
  const value = getMeta('notify_settings');
  if (value == null) return DEFAULT_NOTIFY;
  try {
    return { ...DEFAULT_NOTIFY, ...JSON.parse(value) };
  } catch {
    return DEFAULT_NOTIFY;
  }
}

const saveProfile = async (next) => {
  await setProfile(next);
};

const saveNotify = async (next) => {
  await setNotifySettings(next);
};

/** Every column a person has that reads well in a spreadsheet. */
async function exportContactsCsv() {
  const contacts = (await db.contact.toArray()).filter((c) => !c.deleted);
  const columns = [
    'first_name', 'last_name', 'nickname', 'phone', 'email', 'circle', 'family_role', 'occupation', 'job', 'company',
    'education_level', 'education', 'city', 'country', 'birthday', 'deceased', 'deceased_date',
    'met_date', 'met_place', 'met_context', 'introduced_by', 'tags', 'interests', 'notes',
  ];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [columns.join(',')];
  for (const c of contacts) {
    lines.push(
      columns
        .map((col) => {
          const value = c[col];
          return escape(Array.isArray(value) ? value.join('; ') : value);
        })
        .join(','),
    );
  }
  return lines.join('\n');
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const countsLine = (c) =>
  `${plural(c.contact, 'person', 'people')}, ${plural(c.interaction, 'interaction', 'interactions')}, ${plural(c.reminder, 'reminder', 'reminders')}`;

on('settings.profileText', async (_e, el, field) => {
  await saveProfile({ ...storedProfile(), [field]: el.value });
});
on('settings.profileTags', async (_e, _el, field, value) => {
  await saveProfile({ ...storedProfile(), [field]: value });
});

on('settings.enableNotifications', async () => {
  const result = await requestNotificationPermission();
  if (result === 'granted') {
    await saveNotify({ ...notifySettings(), enabled: true });
    setStatus('Reminders on. Racine will nudge you at most once a day.');
  } else if (result === 'unsupported') {
    setStatus('This browser cannot show notifications. Install the app to your home screen first.');
  } else {
    setStatus('Permission denied — you can re-enable it in your browser settings.');
  }
});
on('settings.disableNotifications', async () => {
  await saveNotify({ ...notifySettings(), enabled: false });
});
on('settings.testNotify', async () => {
  const fired = await checkAndNotify();
  setStatus(fired ? 'Sent a reminder.' : 'Nothing overdue right now (or already reminded today).');
});
on('settings.graceDays', async (_e, el) => {
  await saveNotify({ ...notifySettings(), graceDays: Math.max(0, Number(el.value) || 0) });
});
on('settings.quietDays', async (_e, el) => {
  await saveNotify({ ...notifySettings(), quietDays: Math.max(1, Number(el.value) || 1) });
});

on('settings.strict', async (_e, el) => {
  // Strict mode means nothing leaves the device: sync is disconnected and its settings cleared.
  if (el.checked) disconnectForStrictMode();
  await setStrictLocal(el.checked);
});

on('settings.workbook', async () => {
  setStatus('Building spreadsheet…');
  const blob = await buildFullWorkbook({ excludePrivate: state.excludePrivate });
  downloadBlob(blob, `racine-${todayYmd()}.xlsx`);
  setStatus('Spreadsheet downloaded.');
});
on('settings.excludePrivate', (_e, el) => {
  state.excludePrivate = el.checked;
  render();
});
on('settings.backup', () => downloadBackup());
on('settings.csv', async () => {
  const csv = await exportContactsCsv();
  downloadBlob(new Blob([csv], { type: 'text/csv' }), 'racine-contacts.csv');
});

/** Opens one of the hidden file pickers below. */
on('settings.pick', (_e, _el, id) => {
  document.getElementById(id)?.click();
});
on('settings.importLinkedIn', async (_e, el) => {
  const file = el.files?.[0];
  if (!file) return;
  el.value = '';
  const { added, linked, skipped } = await importLinkedIn(await file.text());
  setStatus(
    added + linked + skipped === 0
      ? 'That file does not look like a LinkedIn Connections export.'
      : `LinkedIn: ${added} new in your Inbox, linked ${linked} existing profile(s), skipped ${skipped}.`,
  );
  if (added > 0) push({ kind: 'inbox' });
});
/** Imports a .vcf, then opens the Inbox on the people it brought. */
async function runVcardImport(text, source) {
  let shown = 0;
  const { added, updated, skipped } = await importVcards(text, {
    source,
    onProgress: (done, total) => {
      if (done - shown >= 20 || done === total) {
        shown = done;
        setStatus(`Reading contacts… ${done} / ${total}`);
      }
    },
  });
  const parts = [`${added} new in your Inbox`];
  if (updated) parts.push(`${updated} already here, completed`);
  if (skipped) parts.push(`${skipped} already here, unchanged`);
  setStatus(`${parts.join(' · ')}.`);
  if (added > 0) push({ kind: 'inbox' });
}

on('settings.importVcard', async (_e, el) => {
  const file = el.files?.[0];
  if (!file) return;
  el.value = '';
  setStatus('Reading contacts…');
  await runVcardImport(await file.text(), 'vcard');
});
on('settings.sample', async () => {
  await runVcardImport(SAMPLE_VCF, 'sample');
});
on('settings.removeSample', async () => {
  const { data } = await import('../store.js');
  const samples = data.tables.contact.filter((c) => !c.deleted && c.imported_from === 'sample');
  if (!samples.length) return setStatus('There are no sample people.');
  if (!window.confirm(`Remove the ${samples.length} sample people, wherever they are now?`)) return;
  for (const c of samples) await deleteContact(c.id);
  setStatus(`Removed ${samples.length} sample people.`);
});
on('settings.openInbox', () => push({ kind: 'inbox' }));
on('settings.theme', (_e, _el, choice) => {
  setTheme(choice);
});
on('settings.importBackup', async (_e, el) => {
  const file = el.files?.[0];
  if (!file) return;
  el.value = '';
  try {
    const { backup, counts } = parseBackup(await file.text());
    const ok = window.confirm(
      `This backup holds ${countsLine(counts)}.\nThis device has ${countsLine(liveCounts())}.\n\n` +
        'Import it? Rows edited more recently on this device are kept, and you can undo the import afterwards.',
    );
    if (!ok) return;
    const { imported } = await applyBackup(backup);
    setStatus(`Imported ${imported} rows.`);
  } catch (err) {
    setStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
  }
});
on('settings.undoImport', async () => {
  if (!window.confirm('Undo the last import? Your data goes back to how it was just before it.')) return;
  try {
    await undoLastImport();
    setStatus('Last import undone.');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err));
  }
});

on('settings.demo', async () => {
  const count = await seedDemoData();
  setStatus(count > 0 ? `Added ${count} sample people.` : 'Sample data already present.');
});
on('settings.erase', async () => {
  if (!window.confirm('Erase all data on this device? This cannot be undone without a backup.')) return;
  await eraseLocalData();
  setStatus('Local data erased.');
});

// ---------------------------------------------------------------- pages

function AppearancePage() {
  return Card(
    { className: 'space-y-3' },
    html`${Segmented({
        value: themeChoice(),
        className: 'seg-fill flex w-full',
        change: (v) => onClick('settings.theme', v),
        options: THEMES,
      })}
      <p class="text-2xs leading-relaxed text-muted">
        Automatic follows your phone or Mac (dark at night if it is set that way). The choice is
        kept on this device only.
      </p>`,
  );
}

// Interaction types: names being typed are drafts until you leave the
// field, so a sync redraw never undoes a half-typed rename.
const typeDrafts = new Map();
on('settings.typeDraft', (_e, el, id) => typeDrafts.set(id, el.value));
on('settings.typeRename', (_e, el, id) => {
  typeDrafts.delete(id);
  renameInteractionType(id, el.value);
  render();
});
on('settings.typeRemove', (_e, _el, id, label) => {
  if (interactionTypes().length <= 1) return;
  if (!window.confirm(`Remove “${label}” from the list? Interactions already logged keep it.`)) return;
  removeInteractionType(id);
  render();
});
on('settings.typeNew', (_e, el) => {
  state.newType = el.value;
});
on('settings.typeAdd', (e, el) => {
  if (e?.type === 'keydown' && e.key !== 'Enter') return;
  e?.preventDefault?.();
  const input = el.closest('[data-type-adder]')?.querySelector('input');
  if (!addInteractionType(input?.value ?? state.newType ?? '')) return;
  state.newType = '';
  if (input) input.value = '';
  render();
});
on('settings.typeReset', () => {
  if (!window.confirm('Go back to the original list of interaction types?')) return;
  typeDrafts.clear();
  resetInteractionTypes();
  render();
});

function InteractionsPage() {
  const types = interactionTypes();
  const custom = types !== INTERACTION_TYPES;
  return html`<div class="space-y-3">
    <p class="px-0.5 text-xs leading-relaxed text-muted">
      The kinds of moment you log with people. Rename them, remove the ones you never use, add
      your own. Shared by all your devices.
    </p>
    <div class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      ${types.map(
        ([id, label]) => html`<div class="flex items-center gap-2 px-3 py-2">
          <input class="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none" data-key="settings-type-${id}" value="${typeDrafts.get(id) ?? label}" aria-label="Name of ${label}" ${onInput('settings.typeDraft', id)} ${onChange('settings.typeRename', id)}>
          <button type="button" ${onClick('settings.typeRemove', id, label)} aria-label="Remove ${label}" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-soft">${Icon('close', { size: 14 })}</button>
        </div>`,
      )}
    </div>
    <div class="flex gap-2" data-type-adder>
      <input class="${inputCls}" data-key="settings-type-new" placeholder="New type — Board games, Gym, Concert…" value="${state.newType ?? ''}" enterkeyhint="done" ${onInput('settings.typeNew')} ${onKeydown('settings.typeAdd')}>
      ${PrimaryButton({ className: 'shrink-0', click: onClick('settings.typeAdd') }, 'Add')}
    </div>
    ${custom ? html`<button type="button" ${onClick('settings.typeReset')} class="px-0.5 text-2xs text-muted underline-offset-2 hover:underline">Back to the original list</button>` : ''}
  </div>`;
}

function ProfilePage() {
  const profile = storedProfile();
  return Card(
    { className: 'space-y-3' },
    html`${Field({ label: 'Your name', hint: 'Racine guesses family from a shared last name.' }, html`<input class="${inputCls}" data-key="settings-profile-name" placeholder="Your name" value="${profile.name}" ${onInput('settings.profileText', 'name')}>`)}
      ${Field({ label: 'Your city' }, html`<input class="${inputCls}" data-key="settings-profile-city" placeholder="Your city" value="${profile.city}" ${onInput('settings.profileText', 'city')}>`)}
      ${Field(
        { label: 'Your interests', hint: 'Used to surface what you have in common with people.' },
        TagInput({
          key: 'settings-profile-interests',
          value: profile.interests,
          change: ['settings.profileTags', 'interests'],
        }),
      )}`,
  );
}

function SyncPage() {
  if (strictLocal()) {
    return Card(
      {},
      html`<p class="text-xs leading-relaxed text-muted">Strict private mode is on (Privacy), so nothing leaves this device. Turn it off to sync.</p>`,
    );
  }
  return CloudSyncCard();
}

function ImportPage() {
  const waiting = inboxContacts().length;
  const samples = keptContacts().concat(inboxContacts(), archivedContacts()).filter((c) => c.imported_from === 'sample').length;
  return html`<div class="space-y-5">
    ${waiting
      ? Card(
          { click: onClick('settings.openInbox'), className: 'flex items-center gap-3' },
          html`${Icon('inbox', { size: 20 })}
            <div class="min-w-0 flex-1">
              <div class="text-sm font-medium">${waiting} ${waiting === 1 ? 'person' : 'people'} in your Inbox</div>
              <div class="text-2xs text-muted">Sort them one by one: keep, set aside, or later.</div>
            </div>
            ${Icon('chevron-right', { size: 16, className: 'text-muted' })}`,
        )
      : ''}

    ${Section(
      { title: 'Contacts from your phone' },
      Card(
        { className: 'space-y-3' },
        html`${PrimaryButton({ className: 'w-full', click: onClick('settings.pick', 'settings-file-vcard') }, 'Choose a .vcf file')}
          <ol class="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
            <li><span class="text-ink">On your iPhone:</span> open Contacts → Lists (top left) → touch and hold <em>All Contacts</em> → Export → Save to Files. Then tap the button above in Racine on the iPhone and pick that file.</li>
            <li><span class="text-ink">On your Mac:</span> Contacts → select everyone (⌘A) → File → Export → Export vCard, then choose that file here.</li>
            <li><span class="text-ink">From iCloud:</span> icloud.com/contacts → select all → the share menu → Export vCard.</li>
          </ol>
          <p class="text-2xs leading-relaxed text-muted">
            Everything comes across: photos, every number and email, addresses, birthdays (even
            without a year), Instagram, WhatsApp, LinkedIn, Snapchat. New people wait in the Inbox —
            nothing appears on the globe or in Today until you keep them. Someone you already have is
            only completed, never overwritten, so importing again is safe. Businesses are skipped.
          </p>`,
      ),
    )}

    ${Section(
      { title: 'Try it first' },
      Card(
        { className: 'space-y-3' },
        html`<p class="text-xs leading-relaxed text-muted">Six made-up people, to see how the Inbox works before importing your own.</p>
          <div class="flex flex-wrap gap-2">
            ${GhostButton({ click: onClick('settings.sample') }, 'Add sample contacts')}
            ${samples ? GhostButton({ click: onClick('settings.removeSample') }, `Remove them (${samples})`) : ''}
          </div>`,
      ),
    )}

    ${Section(
      { title: 'Other sources' },
      Card(
        { className: 'space-y-3' },
        html`<div class="flex flex-wrap gap-2">
            ${GhostButton({ click: onClick('settings.pick', 'settings-file-linkedin') }, 'LinkedIn (Connections.csv)')}
            ${GhostButton({ click: onClick('settings.pick', 'settings-file-backup') }, 'Restore a backup')}
            ${GhostButton({ click: onClick('settings.undoImport') }, 'Undo last restore')}
          </div>
          <p class="text-2xs leading-relaxed text-muted">
            LinkedIn: Settings &amp; Privacy → Data privacy → Get a copy of your data → Connections.
            Backups from the previous version of Racine work too.
          </p>`,
      ),
    )}
    <input id="settings-file-linkedin" type="file" accept=".csv,text/csv" class="hidden" ${onChange('settings.importLinkedIn')}>
    <input id="settings-file-vcard" type="file" accept=".vcf,text/vcard,text/x-vcard" class="hidden" ${onChange('settings.importVcard')}>
    <input id="settings-file-backup" type="file" accept="application/json,.json" class="hidden" ${onChange('settings.importBackup')}>
  </div>`;
}

function ExportPage() {
  return Card(
    { className: 'space-y-3' },
    html`${PrimaryButton({ className: 'w-full', click: onClick('settings.workbook') }, 'Export everything to Excel')}
      <label class="flex items-start gap-2.5 text-xs">
        <input type="checkbox" ${state.excludePrivate ? raw('checked') : ''} ${onChange('settings.excludePrivate')} class="mt-0.5 h-4 w-4 accent-ink">
        <span>
          Leave out people marked private or sensitive
          <span class="mt-0.5 block text-2xs text-muted">
            For a file you plan to share. Their interactions, reminders and links go too.
          </span>
        </span>
      </label>
      <p class="text-2xs leading-relaxed text-muted">
        One workbook, one sheet per category: people, work and education, places, how you met,
        personal details, interactions, reminders, gifts, value exchanged, opportunities,
        connections and reciprocity — plus a summary.
      </p>
      <div class="flex flex-wrap gap-2 border-t border-line pt-3">
        ${GhostButton({ click: onClick('settings.backup') }, 'Backup (JSON)')}
        ${GhostButton({ click: onClick('settings.csv') }, 'Contacts (CSV)')}
      </div>`,
  );
}

function RemindersPage() {
  const notify = notifySettings();
  const permission = notificationPermission();
  return Card(
    { className: 'space-y-3' },
    html`<p class="text-xs leading-relaxed text-muted">
        Get a notification when people slip past their rhythm. Each person's own cadence still
        applies — this is the extra grace on top of it before Racine says anything.
      </p>
      <div class="flex items-center gap-2">
        ${permission === 'granted' && notify.enabled
          ? GhostButton({ click: onClick('settings.disableNotifications') }, 'Turn off')
          : PrimaryButton({ click: onClick('settings.enableNotifications') }, 'Enable reminders')}
        ${permission === 'granted' && notify.enabled && GhostButton({ click: onClick('settings.testNotify') }, 'Test now')}
      </div>
      <div class="grid grid-cols-2 gap-3">
        ${Field(
          { label: 'Grace period (days)' },
          html`<input type="number" min="0" class="${inputCls}" data-key="settings-grace-days" value="${notify.graceDays}" ${onInput('settings.graceDays')}>`,
        )}
        ${Field(
          { label: 'At most once every (days)' },
          html`<input type="number" min="1" class="${inputCls}" data-key="settings-quiet-days" value="${notify.quietDays}" ${onInput('settings.quietDays')}>`,
        )}
      </div>
      <p class="text-2xs text-muted">
        Status:
        ${permission === 'unsupported'
          ? 'not supported in this browser'
          : permission !== 'granted'
            ? 'permission not granted'
            : notify.enabled
              ? 'on'
              : 'off'}
      </p>`,
  );
}

function PrivacyPage() {
  return Card(
    {},
    html`<label class="flex items-start gap-2.5 text-sm">
      <input type="checkbox" ${strictLocal() ? raw('checked') : ''} ${onChange('settings.strict')} class="mt-0.5 h-4 w-4 accent-ink">
      <span>
        Strict private mode
        <span class="mt-0.5 block text-2xs leading-relaxed text-muted">
          Everything stays on this device. Cloud sync is disabled and any existing configuration is
          cleared.
        </span>
      </span>
    </label>`,
  );
}

function MaintenancePage() {
  return Card(
    { className: 'space-y-3' },
    html`<div class="flex flex-wrap gap-2">
        ${GhostButton({ click: onClick('settings.demo') }, 'Load demo data')}
        ${GhostButton({ click: onClick('settings.erase') }, 'Erase this device')}
      </div>
      <p class="text-2xs leading-relaxed text-muted">Erasing only clears this device. With sync on, the cloud copy is not touched.</p>`,
  );
}

const SYNC_LABELS = { local: 'Off', synced: 'On', sending: 'Sending…', checking: 'Checking…', offline: 'Offline', conflict: 'Needs you' };

/** id, title, icon, one-line summary, page. */
function pages() {
  const theme = THEMES.find(([v]) => v === themeChoice())?.[1];
  const waiting = inboxContacts().length;
  const notify = notifySettings();
  return [
    ['appearance', 'Appearance', 'contrast', theme, AppearancePage],
    ['profile', 'Your profile', 'people', storedProfile().name || 'Name, city, interests', ProfilePage],
    ['sync', 'Cloud sync', 'globe', strictLocal() ? 'Off (strict mode)' : loadConfig() ? SYNC_LABELS[syncStatus()] ?? 'On' : 'Off', SyncPage],
    ['interactions', 'Interaction types', 'message', `${interactionTypes().length} kinds — Coffee, Call, Party…`, InteractionsPage],
    ['import', 'Import contacts', 'download', waiting ? `${waiting} waiting in the Inbox` : 'iPhone, Mac, iCloud, LinkedIn', ImportPage],
    ['export', 'Export & backup', 'upload', 'Excel, JSON, CSV', ExportPage],
    ['reminders', 'Reminders', 'clock', notify.enabled && notificationPermission() === 'granted' ? 'On' : 'Off', RemindersPage],
    ['privacy', 'Privacy', 'star', strictLocal() ? 'Strict private mode' : 'Normal', PrivacyPage],
    ['maintenance', 'Maintenance', 'settings', 'Demo data, erase', MaintenancePage],
  ];
}

function currentSettings() {
  return nav.overlays.findLast((o) => o.kind === 'settings');
}

on('settings.page', (_e, _el, page) => {
  const overlay = currentSettings();
  if (!overlay) return;
  overlay.state.page = page;
  state.status = null;
  render();
});
on('settings.back', () => {
  const overlay = currentSettings();
  if (overlay?.state.page) {
    overlay.state.page = null;
    state.status = null;
    render();
  } else pop();
});

/** Opens Settings, optionally on one page ('sync' from the sync badge). */
export function openSettings(page = null) {
  push({ kind: 'settings', state: { page } });
}

export function SettingsSheet(overlay) {
  const all = pages();
  const page = all.find(([id]) => id === overlay.state.page);
  const status = state.status;
  return Sheet(
    { title: page ? page[1] : 'Settings', close: onClick('settings.back'), scrollKey: `settings:${page?.[0] ?? 'index'}` },
    html`<div class="lg:mx-auto lg:max-w-xl">
      ${page
        ? page[4]()
        : html`<div class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            ${all.map(
              ([id, title, icon, summary]) => html`<button type="button" ${onClick('settings.page', id)} class="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-soft lg:hover:bg-soft/60">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-ink">${Icon(icon, { size: 17 })}</span>
                <span class="min-w-0 flex-1">
                  <span class="block text-sm">${title}</span>
                  <span class="block truncate text-2xs text-muted">${summary}</span>
                </span>
                ${Icon('chevron-right', { size: 16, className: 'text-muted' })}
              </button>`,
            )}
          </div>
          <p class="mt-4 text-center text-2xs text-muted">Racine keeps everything on your devices${loadConfig() ? ' and your own cloud copy' : ''}.</p>`}
      ${status ? html`<p class="mt-4 px-0.5 text-xs text-muted" role="status">${status}</p>` : ''}
    </div>`,
  );
}
