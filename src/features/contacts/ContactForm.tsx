import { useEffect, useRef, useState } from 'react';
import { blankContact, saveContact, softDelete } from '../../lib/api';
import {
  type ContactRow,
  type Circle,
  type Energy,
  type FamilyRole,
  type GoalType,
  type LinkType,
  type Occupation,
  type EducationLevel,
  type Pipeline,
  type Privacy,
} from '../../lib/db';
import { resizeToDataUrl } from '../../lib/media';
import { useContact } from '../../lib/hooks';
import { useNav } from '../../lib/nav';
import { Card, ChoiceGrid, Field, PrimaryButton, Sheet, inputCls } from '../../components/ui';
import { CityPicker } from '../../components/CityPicker';
import { TagInput } from '../../components/TagInput';
import { Icon } from '../../components/Icon';
import {
  CIRCLES,
  EDUCATION_LEVELS,
  ENERGIES,
  FAMILY_ROLES,
  GOAL_TYPES,
  LINK_TYPES,
  OCCUPATIONS,
  PIPELINES,
  PRIVACIES,
} from '../../lib/labels';

function Select<T extends string>(props: {
  value: T | null;
  onChange: (v: T | null) => void;
  options: [T, string][];
  allowNone?: boolean;
}) {
  return (
    <select
      className={inputCls}
      value={props.value ?? ''}
      onChange={(e) => props.onChange((e.target.value || null) as T | null)}
    >
      {props.allowNone !== false && <option value="">—</option>}
      {props.options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function ContactForm(props: { id?: string }) {
  const { pop } = useNav();
  const existing = useContact(props.id);
  const [contact, setContact] = useState<ContactRow | null>(props.id ? null : blankContact());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (existing && !contact) setContact(existing);
  }, [existing, contact]);

  if (!contact) return null;
  const patch = (p: Partial<ContactRow>) => setContact((c) => (c ? { ...c, ...p } : c));
  const isFamily = contact.circle === 'family';
  const studies = contact.occupation === 'student' || contact.occupation === 'minor';

  const save = async () => {
    await saveContact(contact, !props.id);
    pop();
  };

  const remove = async () => {
    if (!props.id) return;
    if (!window.confirm('Delete this person? This can be undone only from a backup.')) return;
    await softDelete('contact', props.id);
    pop();
    pop(); // also close the detail view underneath
  };

  return (
    <Sheet
      title={props.id ? 'Edit' : 'New person'}
      onClose={pop}
      action={
        <button type="button" onClick={() => void save()} className="font-medium">
          Save
        </button>
      }
    >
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
            />
            <input
              className={inputCls}
              placeholder="Last name"
              value={contact.last_name ?? ''}
              onChange={(e) => patch({ last_name: e.target.value || null })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Nickname">
            <input
              className={inputCls}
              value={contact.nickname ?? ''}
              onChange={(e) => patch({ nickname: e.target.value || null })}
            />
          </Field>
          <Field label="Birthday">
            <input
              type="date"
              className={inputCls}
              value={contact.birthday ?? ''}
              onChange={(e) => patch({ birthday: e.target.value || null })}
            />
          </Field>
        </div>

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

        <Field label="Circle">
          <ChoiceGrid<Circle>
            value={contact.circle}
            clearable={false}
            onChange={(v) =>
              v && patch({ circle: v, family_role: v === 'family' ? contact.family_role : null })
            }
            options={CIRCLES}
          />
        </Field>

        {isFamily && (
          <Field label="Relative">
            <Select<FamilyRole>
              value={contact.family_role}
              onChange={(v) => patch({ family_role: v })}
              options={FAMILY_ROLES}
            />
          </Field>
        )}

        <Field label="Occupation">
          <Select<Occupation>
            value={contact.occupation}
            onChange={(v) => patch({ occupation: v })}
            options={OCCUPATIONS}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={contact.occupation === 'retired' ? 'Former job' : 'Job'}>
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

        <div className="grid grid-cols-2 gap-3">
          <Field label="Education level">
            <Select<EducationLevel>
              value={contact.education_level}
              onChange={(v) => patch({ education_level: v })}
              options={EDUCATION_LEVELS}
            />
          </Field>
          <Field label={studies ? 'School / university' : 'Studied at'}>
            <input
              className={inputCls}
              value={contact.education ?? ''}
              onChange={(e) => patch({ education: e.target.value || null })}
            />
          </Field>
        </div>

        <Field label="Lives in">
          <CityPicker
            value={{ city: contact.city, country: contact.country, lat: contact.lat, lng: contact.lng }}
            onChange={(p) => patch({ city: p.city, country: p.country, lat: p.lat, lng: p.lng })}
          />
        </Field>
        <Field label="Originally from" hint="Shows as a second point on the map.">
          <CityPicker
            value={{
              city: contact.origin_city,
              country: contact.origin_country,
              lat: contact.origin_lat,
              lng: contact.origin_lng,
            }}
            onChange={(p) =>
              patch({
                origin_city: p.city,
                origin_country: p.country,
                origin_lat: p.lat,
                origin_lng: p.lng,
              })
            }
          />
        </Field>

        <Field label="Interests">
          <TagInput value={contact.interests} onChange={(v) => patch({ interests: v })} />
        </Field>
        <Field label="Tags">
          <TagInput value={contact.tags} onChange={(v) => patch({ tags: v })} />
        </Field>

        {!isFamily && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Met on">
                <input
                  type="date"
                  className={inputCls}
                  value={contact.met_date ?? ''}
                  onChange={(e) => patch({ met_date: e.target.value || null })}
                />
              </Field>
              <Field label="Met at">
                <input
                  className={inputCls}
                  value={contact.met_place ?? ''}
                  onChange={(e) => patch({ met_place: e.target.value || null })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Context">
                <input
                  className={inputCls}
                  value={contact.met_context ?? ''}
                  onChange={(e) => patch({ met_context: e.target.value || null })}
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

        <div className="grid grid-cols-2 gap-3">
          <Field label="Social energy">
            <Select<Energy>
              value={contact.energy}
              onChange={(v) => patch({ energy: v })}
              options={ENERGIES}
            />
          </Field>
          <Field label="Link type">
            <Select<LinkType>
              value={contact.link_type}
              onChange={(v) => patch({ link_type: v })}
              options={LINK_TYPES}
            />
          </Field>
          <Field label="Relationship goal">
            <Select<GoalType>
              value={contact.goal_type}
              onChange={(v) => patch({ goal_type: v })}
              options={GOAL_TYPES}
            />
          </Field>
          <Field label="Pipeline stage">
            <Select<Pipeline>
              value={contact.pipeline}
              onChange={(v) => patch({ pipeline: v })}
              options={PIPELINES}
            />
          </Field>
        </div>

        <Field label="Goal details">
          <input
            className={inputCls}
            value={contact.goal ?? ''}
            onChange={(e) => patch({ goal: e.target.value || null })}
          />
        </Field>

        <Field label="Contact rhythm" hint="Days between touches. Empty uses the circle default.">
          <input
            type="number"
            min={1}
            className={inputCls}
            value={contact.frequency_days ?? ''}
            onChange={(e) =>
              patch({ frequency_days: e.target.value ? Number(e.target.value) : null })
            }
          />
        </Field>

        <Field label="Family notes">
          <textarea
            className={`${inputCls} min-h-16`}
            value={contact.family_notes ?? ''}
            onChange={(e) => patch({ family_notes: e.target.value || null })}
          />
        </Field>
        <Field label="Gift notes" hint="Sizes, allergies, ideas.">
          <textarea
            className={`${inputCls} min-h-16`}
            value={contact.gift_notes ?? ''}
            onChange={(e) => patch({ gift_notes: e.target.value || null })}
          />
        </Field>
        <Field label="Notes">
          <textarea
            className={`${inputCls} min-h-24`}
            value={contact.notes ?? ''}
            onChange={(e) => patch({ notes: e.target.value || null })}
          />
        </Field>
        <Field label="Links" hint="One URL per line.">
          <textarea
            className={`${inputCls} min-h-16`}
            value={contact.links.map((l) => l.url).join('\n')}
            onChange={(e) =>
              patch({
                links: e.target.value
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((url) => {
                    let label = 'link';
                    try {
                      label = new URL(url.startsWith('http') ? url : `https://${url}`).hostname
                        .replace(/^www\./, '')
                        .split('.')[0];
                    } catch {
                      /* keep default label */
                    }
                    return { label, url };
                  }),
              })
            }
          />
        </Field>

        <Field label="Privacy">
          <Select<Privacy>
            value={contact.privacy}
            allowNone={false}
            onChange={(v) => v && patch({ privacy: v })}
            options={PRIVACIES}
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
            Worth meeting again
          </label>
        )}

        {/* Someone can be marked as having passed away — and unmarked, like
            everything else here. The app then stops nudging about them. */}
        <Card className="space-y-3">
          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={contact.deceased}
              onChange={(e) =>
                patch({
                  deceased: e.target.checked,
                  deceased_date: e.target.checked ? contact.deceased_date : null,
                })
              }
              className="h-4 w-4 accent-black dark:accent-white"
            />
            This person has passed away
          </label>
          {contact.deceased && (
            <>
              <Field label="Date (optional)">
                <input
                  type="date"
                  className={inputCls}
                  value={contact.deceased_date ?? ''}
                  onChange={(e) => patch({ deceased_date: e.target.value || null })}
                />
              </Field>
              <p className="text-2xs leading-relaxed text-muted">
                Their profile stays exactly as it is. Racine will stop suggesting follow-ups, and
                their birthday becomes a day of remembrance rather than a reminder.
              </p>
            </>
          )}
        </Card>

        <PrimaryButton
          className="w-full"
          disabled={!contact.first_name.trim()}
          onClick={() => void save()}
        >
          Save
        </PrimaryButton>

        {props.id && (
          <button
            type="button"
            onClick={() => void remove()}
            className="w-full rounded-lg border border-line py-2.5 text-sm text-alert"
          >
            Delete person
          </button>
        )}
      </div>
    </Sheet>
  );
}
