// Log (or plan) an interaction with someone (port of LogInteraction.tsx).
// Overlay: { kind: 'log', contactId, state }.

import { html, on, onChange, onClick, onInput, onKeydown, raw, render } from '../ui/core.js';
import { ChoiceGrid, Field, Pills, PrimaryButton, Sheet, inputCls } from '../ui/components.js';
import { VoiceNoteButton, stopVoice } from '../ui/voice-note.js';
import { nav, pop } from '../ui/nav.js';
import { reminders } from '../selectors.js';
import { blankInteraction, blankReminder, saveInteraction, saveReminder, updateContact } from '../lib/api.js';
import { addDays, toLocalInputValue, todayYmd } from '../lib/dates.js';
import { detectPromises } from '../lib/logic/promises.js';
import { MOODS } from '../lib/labels.js';
import { addInteractionType, interactionTypes } from '../lib/interaction-types.js';
import { openSettings } from '../screens/settings.js';

const voiceKey = (index) => `log-notes-${index}`;

/** State of the log sheet at `index` in the stack, initialised on first use. */
function stateAt(index) {
  const overlay = nav.overlays[index];
  if (!overlay || overlay.kind !== 'log') return null;
  overlay.state.row ??= blankInteraction(overlay.contactId);
  overlay.state.detected ??= [];
  return overlay.state;
}

function close(index) {
  stopVoice(voiceKey(index));
  pop();
}

on('log.close', (_e, _el, index) => close(index));

on('log.patch', (_e, _el, index, field, value) => {
  const s = stateAt(index);
  if (!s || !value) return;
  s.row = { ...s.row, [field]: value };
  render();
});

on('log.mood', (_e, _el, index, value) => {
  const s = stateAt(index);
  if (!s) return;
  s.row = { ...s.row, mood: value };
  render();
});

on('log.newType', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.newType = el.value;
});
on('log.addType', (e, el, index) => {
  if (e?.type === 'keydown' && e.key !== 'Enter') return;
  e?.preventDefault?.();
  const s = stateAt(index);
  if (!s) return;
  const input = el.closest('[data-type-adder]')?.querySelector('input');
  const type = addInteractionType(input?.value ?? s.newType ?? '');
  if (!type) return;
  s.newType = '';
  if (input) input.value = '';
  s.row = { ...s.row, type };
  render();
});
on('log.editTypes', () => openSettings('interactions'));

on('log.date', (_e, el, index) => {
  const s = stateAt(index);
  if (s && el.value) s.row = { ...s.row, date: new Date(el.value).toISOString() };
});

on('log.summary', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.row = { ...s.row, summary: el.value || null };
});

on('log.notes', (_e, el, index) => {
  const s = stateAt(index);
  if (!s) return;
  const before = s.detected.length;
  s.row = { ...s.row, notes: el.value || null };
  s.detected = detectPromises(el.value);
  // Only the promise counter depends on the notes.
  if (s.detected.length !== before) render();
});

on('log.voice', (_e, _el, index, text) => {
  const s = stateAt(index);
  if (!s) return;
  s.row = { ...s.row, notes: s.row.notes ? `${s.row.notes} ${text}` : text };
  render();
});

on('log.reply', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.row = { ...s.row, needs_reply: el.checked };
});

on('log.save', async (_e, _el, index) => {
  const s = stateAt(index);
  if (!s) return;
  const row = s.row;
  const contactId = row.contact_id;
  const isPlanned = new Date(row.date) > new Date();
  await saveInteraction({ ...row, planned: isPlanned || row.planned }, true);
  if (row.summary?.trim()) {
    await updateContact(contactId, { last_topic: row.summary.trim() });
  }
  for (const promise of detectPromises(row.notes ?? '')) {
    await saveReminder(
      blankReminder({
        contact_id: contactId,
        title: promise,
        kind: 'promise',
        due_date: addDays(todayYmd(), 3),
        source: promise,
      }),
      true,
    );
  }
  // Logging a real interaction resolves open follow-up reminders.
  if (!isPlanned) {
    const open = reminders().filter((r) => r.contact_id === contactId && !r.done && r.kind === 'follow_up');
    for (const reminder of open) {
      await saveReminder({ ...reminder, done: true, done_at: new Date().toISOString() }, false);
    }
  }
  close(index);
});

export function LogInteraction(overlay) {
  const index = nav.overlays.indexOf(overlay);
  const state = stateAt(index);
  if (!state) return '';
  const { row, detected } = state;

  return Sheet(
    { title: 'Log interaction', close: onClick('log.close', index), scrollKey: `log:${index}` },
    html`<div class="space-y-6">
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-2xs font-medium uppercase tracking-[0.1em] text-muted">Type</span>
          <button type="button" ${onClick('log.editTypes')} class="text-2xs text-muted underline-offset-2 hover:underline">Edit the list</button>
        </div>
        ${Pills({ value: row.type, clearable: false, options: interactionTypes(), change: (v) => onClick('log.patch', index, 'type', v) })}
        <div class="flex gap-2" data-type-adder>
          <input class="${inputCls}" data-key="log-${index}-newtype" placeholder="Another kind — Board games, Gym…" value="${state.newType ?? ''}" enterkeyhint="done" ${onInput('log.newType', index)} ${onKeydown('log.addType', index)}>
          <button type="button" ${onClick('log.addType', index)} class="shrink-0 rounded-lg border border-line px-3 text-xs">Add</button>
        </div>
      </div>

      ${Field(
        { label: 'How did it go?' },
        Pills({ value: row.mood ?? null, options: MOODS, change: (v) => onClick('log.mood', index, v) }),
      )}

      ${Field(
        { label: 'When', hint: 'A future date plans it into your relational agenda.' },
        html`<input type="datetime-local" class="${inputCls}" data-key="log-${index}-date" value="${toLocalInputValue(row.date)}" ${onInput('log.date', index)}>`,
      )}

      ${Field(
        { label: 'Who reached out?' },
        ChoiceGrid({
          value: row.direction,
          clearable: false,
          change: (v) => onClick('log.patch', index, 'direction', v),
          options: [
            ['me', 'Me'],
            ['them', 'Them'],
            ['mutual', 'Mutual'],
          ],
          columns: 3,
        }),
      )}

      ${Field(
        { label: 'Memorable topic' },
        html`<input class="${inputCls}" data-key="log-${index}-summary" placeholder="Interviewing at Doctolib next week" value="${row.summary ?? ''}" ${onInput('log.summary', index)}>`,
      )}

      ${Field(
        { label: 'Notes' },
        html`<textarea class="${inputCls} min-h-28" data-key="log-${index}-notes" placeholder="Details, promises, follow-ups…" ${onInput('log.notes', index)}>
${row.notes ?? ''}</textarea>
          <div class="mt-2 flex items-center justify-between">
            ${detected.length > 0
              ? html`<span class="text-2xs text-ok">${detected.length} promise${detected.length > 1 ? 's' : ''} → reminder on save</span>`
              : html`<span></span>`}
            ${VoiceNoteButton({ key: voiceKey(index), change: ['log.voice', index] })}
          </div>`,
      )}

      <label class="flex items-center gap-2.5 text-sm">
        <input type="checkbox" ${row.needs_reply ? raw('checked') : ''} ${onChange('log.reply', index)} class="h-4 w-4 accent-ink">
        Awaiting their reply
      </label>

      ${PrimaryButton({ className: 'w-full', click: onClick('log.save', index) }, 'Save')}
    </div>`,
  );
}
