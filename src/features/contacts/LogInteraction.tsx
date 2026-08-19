import { useState } from 'react';
import { blankInteraction, blankReminder, saveInteraction, saveReminder, updateContact } from '../../lib/api';
import { db, type InteractionRow, type InteractionType } from '../../lib/db';
import { addDays, todayYmd } from '../../lib/dates';
import { detectPromises } from '../../lib/logic/promises';
import { useNav } from '../../lib/nav';
import { Field, PrimaryButton, Sheet, inputCls } from '../../components/ui';
import { VoiceNoteButton } from './VoiceNoteButton';

const TYPES: { id: InteractionType; label: string }[] = [
  { id: 'message', label: '💬 Message' },
  { id: 'call', label: '📞 Call' },
  { id: 'coffee', label: '☕️ Coffee' },
  { id: 'meetup', label: '🤝 Met up' },
  { id: 'event', label: '🎪 Event' },
  { id: 'gift', label: '🎁 Gift' },
  { id: 'other', label: '✨ Other' },
];

export function LogInteraction(props: { contactId: string }) {
  const { pop } = useNav();
  const [row, setRow] = useState<InteractionRow>(() => blankInteraction(props.contactId));
  const [detected, setDetected] = useState<string[]>([]);
  const patch = (p: Partial<InteractionRow>) => setRow((r) => ({ ...r, ...p }));

  const save = async () => {
    const isPlanned = new Date(row.date) > new Date();
    await saveInteraction({ ...row, planned: isPlanned || row.planned }, true);
    if (row.summary?.trim()) {
      await updateContact(props.contactId, { last_topic: row.summary.trim() });
    }
    // Promises inside the note become reminders.
    for (const promise of detectPromises(row.notes ?? '')) {
      await saveReminder(
        blankReminder({
          contact_id: props.contactId,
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
      const open = await db.reminder
        .where('contact_id')
        .equals(props.contactId)
        .filter((r) => !r.deleted && !r.done && r.kind === 'follow_up')
        .toArray();
      for (const reminder of open) {
        await saveReminder({ ...reminder, done: true, done_at: new Date().toISOString() }, false);
      }
    }
    pop();
  };

  return (
    <Sheet title="Log interaction" onClose={pop}>
      <div className="space-y-4">
        <Field label="Type">
          <div className="flex flex-wrap gap-1.5">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => patch({ type: t.id })}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                  row.type === t.id
                    ? 'bg-accent-600 text-white'
                    : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="When (a future date plans it in your relational agenda)">
          <input
            type="datetime-local"
            className={inputCls}
            value={row.date.slice(0, 16)}
            onChange={(e) => e.target.value && patch({ date: new Date(e.target.value).toISOString() })}
          />
        </Field>

        <Field label="Who initiated?">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['me', 'Me'],
                ['them', 'Them'],
                ['mutual', 'Mutual'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => patch({ direction: id })}
                className={`rounded-xl px-3 py-2 text-sm font-medium ${
                  row.direction === id
                    ? 'bg-accent-600 text-white'
                    : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Memorable topic (one line)">
          <input
            className={inputCls}
            placeholder="“Interviewing at Doctolib next week”"
            value={row.summary ?? ''}
            onChange={(e) => patch({ summary: e.target.value || null })}
          />
        </Field>

        <Field label="Notes">
          <textarea
            className={`${inputCls} min-h-24`}
            value={row.notes ?? ''}
            onChange={(e) => {
              patch({ notes: e.target.value || null });
              setDetected(detectPromises(e.target.value));
            }}
            placeholder="Details, promises (“I need to send her…”), follow-ups…"
          />
          <div className="mt-1.5 flex items-center justify-between">
            {detected.length > 0 ? (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                ✓ {detected.length} promise{detected.length > 1 ? 's' : ''} detected → reminder on save
              </span>
            ) : (
              <span />
            )}
            <VoiceNoteButton
              onText={(t) => patch({ notes: row.notes ? `${row.notes} ${t}` : t })}
            />
          </div>
        </Field>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={row.needs_reply}
            onChange={(e) => patch({ needs_reply: e.target.checked })}
            className="h-4 w-4 accent-indigo-600"
          />
          Awaiting their reply
        </label>

        <PrimaryButton className="w-full" onClick={() => void save()}>
          Save
        </PrimaryButton>
      </div>
    </Sheet>
  );
}
