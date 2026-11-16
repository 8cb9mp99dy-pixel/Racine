// Review → Settings: profile, reminders, privacy, export, import and
// maintenance (port of SettingsPanel.tsx). Cloud sync is rebuilt in a
// later phase; until then its section only says so.

import { html, on, onChange, onClick, onInput, raw, render } from '../ui/core.js';
import { Card, Field, GhostButton, PrimaryButton, Section, TagInput, inputCls } from '../ui/components.js';
import { profile as storedProfile, strictLocal } from '../selectors.js';
import { applyBackup, downloadBackup, eraseLocalData, getMeta, liveCounts, parseBackup, undoLastImport } from '../store.js';
import { setProfile, setStrictLocal } from '../lib/settings.js';
import { db } from '../lib/db.js';
import { buildFullWorkbook, downloadBlob } from '../lib/export/workbook.js';
import { importVcards } from '../lib/vcard.js';
import { importLinkedIn } from '../lib/linkedin.js';
import { todayYmd } from '../lib/dates.js';
import { seedDemoData } from '../lib/demo.js';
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
  // Only stored for now: it will keep cloud sync off once sync exists again.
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
      : `LinkedIn: added ${added}, linked ${linked} existing profile(s), skipped ${skipped}.`,
  );
});
on('settings.importVcard', async (_e, el) => {
  const file = el.files?.[0];
  if (!file) return;
  el.value = '';
  const { added, skipped } = await importVcards(await file.text());
  setStatus(`Imported ${added} contact(s), skipped ${skipped} already known.`);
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

export function SettingsPanel() {
  const profile = storedProfile();
  const strict = strictLocal();
  const notify = notifySettings();
  const permission = notificationPermission();
  const status = state.status;

  return html`<div>
    ${Section(
      { title: 'Your profile' },
      Card(
        { className: 'space-y-3' },
        html`<input class="${inputCls}" data-key="settings-profile-name" placeholder="Your name" value="${profile.name}" ${onInput('settings.profileText', 'name')}>
          <input class="${inputCls}" data-key="settings-profile-city" placeholder="Your city" value="${profile.city}" ${onInput('settings.profileText', 'city')}>
          ${Field(
            { label: 'Your interests', hint: 'Used to surface what you have in common with people.' },
            TagInput({
              key: 'settings-profile-interests',
              value: profile.interests,
              change: ['settings.profileTags', 'interests'],
            }),
          )}`,
      ),
    )}

    ${Section(
      { title: 'Reminders' },
      Card(
        { className: 'space-y-3' },
        html`<p class="text-xs leading-relaxed text-muted">
            Get a notification when people slip past their rhythm. Each person's own cadence still
            applies — this is the extra grace on top of it before Racine says anything.
          </p>
          <div class="flex items-center gap-2">
            ${permission === 'granted' && notify.enabled
              ? GhostButton({ click: onClick('settings.disableNotifications') }, 'Turn off')
              : PrimaryButton({ click: onClick('settings.enableNotifications') }, 'Enable reminders')}
            ${permission === 'granted' &&
            notify.enabled &&
            GhostButton({ click: onClick('settings.testNotify') }, 'Test now')}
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
      ),
    )}

    ${Section(
      { title: 'Privacy' },
      Card(
        {},
        html`<label class="flex items-start gap-2.5 text-sm">
          <input type="checkbox" ${strict ? raw('checked') : ''} ${onChange('settings.strict')} class="mt-0.5 h-4 w-4 accent-black dark:accent-white">
          <span>
            Strict private mode
            <span class="mt-0.5 block text-2xs leading-relaxed text-muted">
              Everything stays on this device. Cloud sync is disabled and any existing
              configuration is cleared.
            </span>
          </span>
        </label>`,
      ),
    )}

    ${!strict &&
    Section(
      { title: 'Cloud sync' },
      Card({}, html`<p class="text-xs leading-relaxed text-muted">Not set up yet — everything stays on this device.</p>`),
    )}

    ${Section(
      { title: 'Export' },
      Card(
        { className: 'space-y-3' },
        html`${PrimaryButton({ className: 'w-full', click: onClick('settings.workbook') }, 'Export everything to Excel')}
          <label class="flex items-start gap-2.5 text-xs">
            <input type="checkbox" ${state.excludePrivate ? raw('checked') : ''} ${onChange('settings.excludePrivate')} class="mt-0.5 h-4 w-4 accent-black dark:accent-white">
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
      ),
    )}

    ${Section(
      { title: 'Import' },
      Card(
        { className: 'space-y-3' },
        html`<div class="flex flex-wrap gap-2">
            ${GhostButton({ click: onClick('settings.pick', 'settings-file-vcard') }, 'Phone contacts (.vcf)')}
            ${GhostButton({ click: onClick('settings.pick', 'settings-file-linkedin') }, 'LinkedIn (Connections.csv)')}
            ${GhostButton({ click: onClick('settings.pick', 'settings-file-backup') }, 'Restore backup')}
            ${GhostButton({ click: onClick('settings.undoImport') }, 'Undo last import')}
          </div>
          <p class="text-2xs leading-relaxed text-muted">
            Importing never overwrites what you have written: people whose name already exists are
            skipped (LinkedIn only adds their profile link), and imported ones are tagged so you can
            find them. LinkedIn: Settings &amp; Privacy → Data privacy → Get a copy of your data →
            Connections. Works with backups from the previous version of Racine too.
          </p>
          <input id="settings-file-linkedin" type="file" accept=".csv,text/csv" class="hidden" ${onChange('settings.importLinkedIn')}>
          <input id="settings-file-vcard" type="file" accept=".vcf,text/vcard" class="hidden" ${onChange('settings.importVcard')}>
          <input id="settings-file-backup" type="file" accept="application/json,.json" class="hidden" ${onChange('settings.importBackup')}>`,
      ),
    )}

    ${Section(
      { title: 'Maintenance' },
      Card(
        {},
        html`<div class="flex flex-wrap gap-2">
          ${GhostButton({ click: onClick('settings.demo') }, 'Load sample data')}
          ${GhostButton({ click: onClick('settings.erase') }, 'Erase local data')}
        </div>`,
      ),
    )}

    ${status && html`<p class="px-0.5 pb-4 text-xs text-muted" role="status">${status}</p>`}
  </div>`;
}
