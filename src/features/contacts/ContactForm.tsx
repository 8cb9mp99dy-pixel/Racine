import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { blankContact, saveContact, softDelete } from '../../lib/api';
import {
  db,
  type ContactRow,
  type Circle,
  type Energy,
  type GoalType,
  type LinkType,
  type Pipeline,
  type Privacy,
} from '../../lib/db';
import { resizeToDataUrl } from '../../lib/media';
import { useNav } from '../../lib/nav';
import { Field, PrimaryButton, Sheet, inputCls } from '../../components/ui';
import { CityPicker } from '../../components/CityPicker';
import { TagInput } from '../../components/TagInput';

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
  const existing = useLiveQuery(
    async () => (props.id ? db.contact.get(props.id) : undefined),
    [props.id],
  );
  const [contact, setContact] = useState<ContactRow | null>(props.id ? null : blankContact());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (existing && !contact) setContact(existing);
  }, [existing, contact]);

  if (!contact) return null;
  const patch = (p: Partial<ContactRow>) => setContact((c) => (c ? { ...c, ...p } : c));

  const save = async () => {
    await saveContact(contact, !props.id);
    pop();
  };

  const remove = async () => {
    if (!props.id) return;
    if (!window.confirm('Delete this person? (soft delete, sync-safe)')) return;
    await softDelete('contact', props.id);
    pop();
    pop(); // also close the detail view underneath
  };

  return (
    <Sheet
      title={props.id ? 'Edit person' : 'New person'}
      onClose={pop}
      action={
        <button type="button" onClick={() => void save()} className="font-semibold text-accent-600 dark:text-accent-400">
          Save
        </button>
      }
    >
      <div className="space-y-4">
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
            />
            <input
              className={inputCls}
              placeholder="Last name"
              value={contact.last_name ?? ''}
              onChange={(e) => patch({ last_name: e.target.value || null })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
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

        <div className="grid grid-cols-2 gap-2">
          <Field label="Circle">
            <Select<Circle>
              value={contact.circle}
              allowNone={false}
              onChange={(v) => v && patch({ circle: v })}
              options={[
                ['family', 'Family'],
                ['friends', 'Friends'],
                ['work', 'Work network'],
                ['acquaintances', 'Acquaintances'],
              ]}
            />
          </Field>
          <Field label="Social energy">
            <Select<Energy>
              value={contact.energy}
              onChange={(v) => patch({ energy: v })}
              options={[
                ['close', 'Close'],
                ['friendly', 'Friendly'],
                ['professional', 'Professional'],
                ['casual', 'Casual'],
                ['nurture', 'To nurture'],
              ]}
            />
          </Field>
          <Field label="Link type">
            <Select<LinkType>
              value={contact.link_type}
              onChange={(v) => patch({ link_type: v })}
              options={[
                ['direct', 'Direct contact'],
                ['trusted', 'Trusted contact'],
                ['mentor', 'Mentor'],
                ['ex_colleague', 'Former colleague'],
                ['prospect', 'Prospect'],
                ['to_introduce', 'Person to introduce'],
              ]}
            />
          </Field>
          <Field label="Privacy">
            <Select<Privacy>
              value={contact.privacy}
              allowNone={false}
              onChange={(v) => v && patch({ privacy: v })}
              options={[
                ['normal', 'Normal'],
                ['private', 'Private'],
                ['sensitive', 'Sensitive'],
              ]}
            />
          </Field>
        </div>

        <Field label="Contact rhythm (days between touches — empty = circle default)">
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

        <div className="grid grid-cols-2 gap-2">
          <Field label="Job">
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
        <Field label="Education">
          <input
            className={inputCls}
            value={contact.education ?? ''}
            onChange={(e) => patch({ education: e.target.value || null })}
          />
        </Field>

        <Field label="Lives in">
          <CityPicker
            value={{ city: contact.city, country: contact.country, lat: contact.lat, lng: contact.lng }}
            onChange={(p) => patch({ city: p.city, country: p.country, lat: p.lat, lng: p.lng })}
          />
        </Field>
        <Field label="Originally from (optional — shows as a second point on the map)">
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

        <Field label="Interests (sport, music, food…)">
          <TagInput value={contact.interests} onChange={(v) => patch({ interests: v })} />
        </Field>
        <Field label="Tags (sector, language, anything)">
          <TagInput value={contact.tags} onChange={(v) => patch({ tags: v })} />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Met on">
            <input
              type="date"
              className={inputCls}
              value={contact.met_date ?? ''}
              onChange={(e) => patch({ met_date: e.target.value || null })}
            />
          </Field>
          <Field label="Met at (place/event)">
            <input
              className={inputCls}
              value={contact.met_place ?? ''}
              onChange={(e) => patch({ met_place: e.target.value || null })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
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

        <div className="grid grid-cols-2 gap-2">
          <Field label="Relationship goal">
            <Select<GoalType>
              value={contact.goal_type}
              onChange={(v) => patch({ goal_type: v })}
              options={[
                ['see_again', 'See them again'],
                ['become_friends', 'Become friends'],
                ['collaborate', 'Collaborate'],
                ['keep_in_touch', 'Keep in touch'],
              ]}
            />
          </Field>
          <Field label="Pipeline stage">
            <Select<Pipeline>
              value={contact.pipeline}
              onChange={(v) => patch({ pipeline: v })}
              options={[
                ['met', 'Met'],
                ['follow_up', 'To follow up'],
                ['in_discussion', 'In discussion'],
                ['opportunity', 'Opportunity'],
                ['established', 'Established'],
              ]}
            />
          </Field>
        </div>
        <Field label="Goal details">
          <input
            className={inputCls}
            placeholder="“Would love to work on a project together”"
            value={contact.goal ?? ''}
            onChange={(e) => patch({ goal: e.target.value || null })}
          />
        </Field>

        <Field label="Family (partner, kids…)">
          <textarea
            className={`${inputCls} min-h-16`}
            value={contact.family_notes ?? ''}
            onChange={(e) => patch({ family_notes: e.target.value || null })}
          />
        </Field>
        <Field label="Gift notes (sizes, allergies, ideas)">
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
        <Field label="Social links (one URL per line)">
          <textarea
            className={`${inputCls} min-h-16`}
            placeholder={'https://linkedin.com/in/…\nhttps://instagram.com/…'}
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

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={contact.to_meet_again}
            onChange={(e) => patch({ to_meet_again: e.target.checked })}
            className="h-4 w-4 accent-indigo-600"
          />
          ⭐ Worth meeting again
        </label>

        <PrimaryButton className="w-full" disabled={!contact.first_name.trim()} onClick={() => void save()}>
          Save
        </PrimaryButton>

        {props.id && (
          <button
            type="button"
            onClick={() => void remove()}
            className="w-full rounded-xl border border-rose-200 py-2.5 text-sm font-medium text-rose-600 dark:border-rose-900 dark:text-rose-400"
          >
            Delete person
          </button>
        )}
      </div>
    </Sheet>
  );
}
