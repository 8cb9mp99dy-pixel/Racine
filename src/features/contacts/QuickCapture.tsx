import { useRef, useState } from 'react';
import { blankContact, blankReminder, saveContact, saveReminder } from '../../lib/api';
import type { Circle, ContactRow } from '../../lib/db';
import { addDays, todayYmd } from '../../lib/dates';
import { detectPromises } from '../../lib/logic/promises';
import { resizeToDataUrl } from '../../lib/media';
import { useNav } from '../../lib/nav';
import {
  ChoiceGrid,
  Field,
  GhostButton,
  PrimaryButton,
  Sheet,
  inputCls,
} from '../../components/ui';
import { CityPicker } from '../../components/CityPicker';
import { Icon } from '../../components/Icon';
import { CIRCLES, EDUCATION_LEVELS, FAMILY_ROLES, OCCUPATIONS } from '../../lib/labels';
import { VoiceNoteButton } from './VoiceNoteButton';

const CONTEXTS = ['Party', 'Work', 'Conference', 'Sport', 'Through a friend', 'Travel', 'Other'];

/**
 * Capture in three steps: who they are to you (family first — asking a
 * cousin "where did you meet?" makes no sense), then the facts, then the
 * free note last, once everything structured is already down.
 */
export function QuickCapture() {
  const { pop, replace } = useNav();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [contact, setContact] = useState<ContactRow>(() => blankContact({ met_date: null }));
  const [notes, setNotes] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<ContactRow>) => setContact((c) => ({ ...c, ...p }));
  const isFamily = contact.circle === 'family';

  const finish = async () => {
    const row = { ...contact, notes: notes.trim() || null };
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
    replace({ kind: 'contact', id: row.id });
  };

  const titles = { 1: 'Who is this?', 2: 'A few details', 3: 'Anything to remember?' } as const;

  return (
    <Sheet title={titles[step]} onClose={pop}>
      {step === 1 && (
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-soft text-muted"
            >
              {contact.photo ? (
                <img src={contact.photo} alt="" className="h-full w-full object-cover" />
              ) : (
                <Icon name="camera" size={22} />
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
                placeholder="First name"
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

          <Field label="How do you know them?">
            <ChoiceGrid<Circle>
              value={contact.circle}
              clearable={false}
              onChange={(v) =>
                v &&
                patch({
                  circle: v,
                  // Switching away from family clears the relative field.
                  family_role: v === 'family' ? contact.family_role : null,
                })
              }
              options={CIRCLES}
            />
          </Field>

          {isFamily ? (
            <Field label="Relative">
              <ChoiceGrid
                value={contact.family_role}
                onChange={(v) => patch({ family_role: v })}
                options={FAMILY_ROLES}
                columns={3}
              />
            </Field>
          ) : (
            <>
              <Field label="Where did you meet?">
                <input
                  className={inputCls}
                  placeholder="Place or event"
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
                      className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                        contact.met_context === ctx
                          ? 'border-ink bg-ink font-medium text-page'
                          : 'border-line text-muted'
                      }`}
                    >
                      {ctx}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="When">
                  <input
                    type="date"
                    className={inputCls}
                    value={contact.met_date ?? ''}
                    onChange={(e) => patch({ met_date: e.target.value || null })}
                  />
                </Field>
                <Field label="Introduced by">
                  <input
                    className={inputCls}
                    value={contact.introduced_by ?? ''}
                    onChange={(e) => patch({ introduced_by: e.target.value || null })}
                  />
                </Field>
              </div>
            </>
          )}

          <PrimaryButton
            className="w-full"
            disabled={!contact.first_name.trim()}
            onClick={() => setStep(2)}
          >
            Continue
          </PrimaryButton>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <Field label="What do they do?">
            <ChoiceGrid
              value={contact.occupation}
              onChange={(v) => patch({ occupation: v })}
              options={OCCUPATIONS}
              columns={3}
            />
          </Field>

          {(contact.occupation === 'employed' ||
            contact.occupation === 'self_employed' ||
            contact.occupation === 'retired' ||
            contact.occupation === 'other' ||
            contact.occupation === null) && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={contact.occupation === 'retired' ? 'Former job' : 'Job title'}>
                <input
                  className={inputCls}
                  value={contact.job ?? ''}
                  onChange={(e) => patch({ job: e.target.value || null })}
                />
              </Field>
              <Field label="Company">
                <input
                  className={inputCls}
                  value={contact.company ?? ''}
                  onChange={(e) => patch({ company: e.target.value || null })}
                />
              </Field>
            </div>
          )}

          {(contact.occupation === 'student' || contact.occupation === 'minor') && (
            <>
              <Field label="Studying at what level?">
                <ChoiceGrid
                  value={contact.education_level}
                  onChange={(v) => patch({ education_level: v })}
                  options={EDUCATION_LEVELS}
                  columns={3}
                />
              </Field>
              <Field label="School or university">
                <input
                  className={inputCls}
                  value={contact.education ?? ''}
                  onChange={(e) => patch({ education: e.target.value || null })}
                />
              </Field>
            </>
          )}

          <Field label="Where do they live?">
            <CityPicker
              value={{
                city: contact.city,
                country: contact.country,
                lat: contact.lat,
                lng: contact.lng,
              }}
              onChange={(p) => patch({ city: p.city, country: p.country, lat: p.lat, lng: p.lng })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <input
                type="tel"
                className={inputCls}
                value={contact.phone ?? ''}
                onChange={(e) => patch({ phone: e.target.value || null })}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                className={inputCls}
                value={contact.email ?? ''}
                onChange={(e) => patch({ email: e.target.value || null })}
              />
            </Field>
          </div>

          <Field label="Birthday">
            <input
              type="date"
              className={inputCls}
              value={contact.birthday ?? ''}
              onChange={(e) => patch({ birthday: e.target.value || null })}
            />
          </Field>

          {!isFamily && (
            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={contact.to_meet_again}
                onChange={(e) => patch({ to_meet_again: e.target.checked })}
                className="h-4 w-4 accent-black dark:accent-white"
              />
              Brief encounter, but worth meeting again
            </label>
          )}

          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => setStep(1)}>
              Back
            </GhostButton>
            <PrimaryButton className="flex-1" onClick={() => setStep(3)}>
              Continue
            </PrimaryButton>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          <Field
            label="Quick note"
            hint="Anything you talked about, details worth remembering, or something you promised — promises become reminders on their own."
          >
            <textarea
              className={`${inputCls} min-h-40`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Just moved from Lyon, into climbing, I need to send them that article…"
              autoFocus
            />
            <div className="mt-2 flex items-center justify-between">
              {detectPromises(notes).length > 0 ? (
                <span className="text-2xs text-ok">
                  {detectPromises(notes).length} promise
                  {detectPromises(notes).length > 1 ? 's' : ''} detected
                </span>
              ) : (
                <span />
              )}
              <VoiceNoteButton onText={(t) => setNotes((n) => (n ? `${n} ${t}` : t))} />
            </div>
          </Field>

          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => setStep(2)}>
              Back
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
