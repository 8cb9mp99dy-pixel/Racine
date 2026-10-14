import { useState } from 'react';
import { blankInteraction, blankReminder, saveInteraction, saveReminder, updateContact } from '../../lib/api';
import { db, type InteractionRow, type InteractionType } from '../../lib/db';
import { addDays, toLocalInputValue, todayYmd } from '../../lib/dates';
import { detectPromises } from '../../lib/logic/promises';
import { INTERACTION_TYPES } from '../../lib/labels';
import { useNav } from '../../lib/nav';
import { ChoiceGrid, Field, PrimaryButton, Sheet, inputCls } from '../../components/ui';
import { VoiceNoteButton } from './VoiceNoteButton';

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
      <div className="space-y-6">
        <Field label="Type">
          <ChoiceGrid<InteractionType>
            value={row.type}
            clearable={false}
            onChange={(v) => v && patch({ type: v })}
            options={INTERACTION_TYPES}
            columns={4}
          />
        </Field>

        <Field label="When" hint="A future date plans it into your relational agenda.">
          <input
            type="datetime-local"
            className={inputCls}
            value={toLocalInputValue(row.date)}
            onChange={(e) => e.target.value && patch({ date: new Date(e.target.value).toISOString() })}
          />
        </Field>

        <Field label="Who reached out?">
          <ChoiceGrid
            value={row.direction}
            clearable={false}
            onChange={(v) => v && patch({ direction: v })}
            options={[
              ['me', 'Me'],
              ['them', 'Them'],
              ['mutual', 'Mutual'],
            ]}
            columns={3}
          />
        </Field>

        <Field label="Memorable topic">
          <input
            className={inputCls}
            placeholder="Interviewing at Doctolib next week"
            value={row.summary ?? ''}
            onChange={(e) => patch({ summary: e.target.value || null })}
          />
        </Field>

        <Field label="Notes">
          <textarea
            className={`${inputCls} min-h-28`}
            value={row.notes ?? ''}
            onChange={(e) => {
              patch({ notes: e.target.value || null });
              setDetected(detectPromises(e.target.value));
            }}
            placeholder="Details, promises, follow-ups…"
          />
          <div className="mt-2 flex items-center justify-between">
            {detected.length > 0 ? (
              <span className="text-2xs text-ok">
                {detected.length} promise{detected.length > 1 ? 's' : ''} → reminder on save
              </span>
            ) : (
              <span />
            )}
            <VoiceNoteButton onText={(t) => patch({ notes: row.notes ? `${row.notes} ${t}` : t })} />
          </div>
        </Field>

        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={row.needs_reply}
            onChange={(e) => patch({ needs_reply: e.target.checked })}
            className="h-4 w-4 accent-black dark:accent-white"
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
