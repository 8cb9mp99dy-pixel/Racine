import { useRef, useState } from 'react';
import { blankContact, blankReminder, saveContact, saveReminder } from '../../lib/api';
import type { Circle, ContactRow } from '../../lib/db';
import { addDays, todayYmd } from '../../lib/dates';
import { detectPromises } from '../../lib/logic/promises';
import { resizeToDataUrl } from '../../lib/media';
import { useNav } from '../../lib/nav';
import { Field, GhostButton, PrimaryButton, Sheet, inputCls } from '../../components/ui';
import { CityPicker } from '../../components/CityPicker';
import { VoiceNoteButton } from './VoiceNoteButton';

const CONTEXTS = ['Party', 'Work', 'Conference', 'Sport', 'Through a friend', 'Travel', 'Other'];

// Two-step flow: 20-second capture right after meeting someone, then a
// short assisted onboarding (2-3 questions) to round out the file.
export function QuickCapture() {
  const { pop, openContact } = useNav();
  const [step, setStep] = useState<1 | 2>(1);
  const [contact, setContact] = useState<ContactRow>(() => blankContact());
  const [notes, setNotes] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<ContactRow>) => setContact((c) => ({ ...c, ...p }));

  const finish = async () => {
    const finalNotes = notes.trim() || null;
    const row = { ...contact, notes: finalNotes };
    await saveContact(row, true);
    // Promises hiding in the note become reminders automatically.
    for (const promise of detectPromises(notes)) {
      await saveReminder(
        blankReminder({
          contact_id: row.id,
          title: promise,
          kind: 'promise',
          due_date: addDays(todayYmd(), 3),
          source: promise,
        }),
        true,
      );
    }
    pop();
    openContact(row.id);
  };

  const header = step === 1 ? 'New person' : 'A few quick questions';

  return (
    <Sheet title={header} onClose={pop}>
      {step === 1 && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-2xl dark:bg-gray-800"
            >
              {contact.photo ? (
                <img src={contact.photo} alt="" className="h-full w-full object-cover" />
              ) : (
                '📷'
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) patch({ photo: await resizeToDataUrl(file) });
              }}
            />
            <div className="flex-1 space-y-2">
              <input
                className={inputCls}
                placeholder="First name *"
                value={contact.first_name}
                onChange={(e) => patch({ first_name: e.target.value })}
                autoFocus
              />
              <input
                className={inputCls}
                placeholder="Last name"
                value={contact.last_name ?? ''}
                onChange={(e) => patch({ last_name: e.target.value || null })}
              />
            </div>
          </div>

          <Field label="Where did you meet?">
            <input
              className={inputCls}
              placeholder="Place or event — “Lisbon Web Summit”, “Léa's birthday”…"
              value={contact.met_place ?? ''}
              onChange={(e) => patch({ met_place: e.target.value || null })}
            />
          </Field>

          <Field label="Context">
            <div className="flex flex-wrap gap-1.5">
              {CONTEXTS.map((ctx) => (
                <button
                  key={ctx}
                  type="button"
                  onClick={() => patch({ met_context: contact.met_context === ctx ? null : ctx })}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    contact.met_context === ctx
                      ? 'bg-accent-600 text-white'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  }`}
                >
                  {ctx}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Who introduced you? (optional)">
            <input
              className={inputCls}
              value={contact.introduced_by ?? ''}
              onChange={(e) => patch({ introduced_by: e.target.value || null })}
            />
          </Field>

          <Field label="Quick note (what you talked about, details to remember)">
            <textarea
              className={`${inputCls} min-h-24`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="“Works in fintech, just moved from Lyon, I need to send him that article…”"
            />
            <div className="mt-1.5 flex justify-end">
              <VoiceNoteButton onText={(t) => setNotes((n) => (n ? `${n} ${t}` : t))} />
            </div>
          </Field>

          <PrimaryButton
            className="w-full"
            disabled={!contact.first_name.trim()}
            onClick={() => setStep(2)}
          >
            Continue →
          </PrimaryButton>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Field label="What do they do for a living?">
            <input
              className={inputCls}
              placeholder="Job title"
              value={contact.job ?? ''}
              onChange={(e) => patch({ job: e.target.value || null })}
            />
            <input
              className={`${inputCls} mt-2`}
              placeholder="Company"
              value={contact.company ?? ''}
              onChange={(e) => patch({ company: e.target.value || null })}
            />
          </Field>

          <Field label="Where do they live?">
            <CityPicker
              value={{
                city: contact.city,
                country: contact.country,
                lat: contact.lat,
                lng: contact.lng,
              }}
              onChange={(p) =>
                patch({ city: p.city, country: p.country, lat: p.lat, lng: p.lng })
              }
            />
          </Field>

          <Field label="Which circle do they belong to?">
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['family', 'Family'],
                  ['friends', 'Friends'],
                  ['work', 'Work'],
                  ['acquaintances', 'Acquaintance'],
                ] as [Circle, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patch({ circle: id })}
                  className={`rounded-xl px-3 py-2 text-sm font-medium ${
                    contact.circle === id
                      ? 'bg-accent-600 text-white'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={contact.to_meet_again}
              onChange={(e) => patch({ to_meet_again: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
            ⭐ Brief encounter, but worth meeting again
          </label>

          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => void finish()}>
              Skip &amp; save
            </GhostButton>
            <PrimaryButton className="flex-1" onClick={() => void finish()}>
              Save
            </PrimaryButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}
