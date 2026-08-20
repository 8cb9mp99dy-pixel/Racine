import { useMemo, useState } from 'react';
import {
  blankConnection,
  blankOpportunity,
  blankReminder,
  blankValueLog,
  completeReminder,
  saveConnection,
  saveContact,
  saveOpportunity,
  saveReminder,
  saveValueLog,
  softDelete,
  updateContact,
} from '../../lib/api';
import type { ContactRow, Gift, OpportunityRow } from '../../lib/db';
import { addDays, ageFromBirthday, daysAgo, formatDate, timeAgo, todayYmd } from '../../lib/dates';
import {
  useConnections,
  useContact,
  useContacts,
  useInteractionsFor,
  useOpportunities,
  useProfile,
  useReminders,
  useValueLogs,
} from '../../lib/hooks';
import { contactStatus } from '../../lib/logic/status';
import { activityIdeas, followUpSuggestions, reconnectPretexts } from '../../lib/logic/suggestions';
import { computeReciprocity, warmthScore } from '../../lib/logic/warmth';
import { countryName } from '../../lib/geo';
import {
  CIRCLES,
  EDUCATION_LEVELS,
  ENERGIES,
  FAMILY_ROLES,
  GOAL_TYPES,
  INTERACTION_TYPES,
  LINK_TYPES,
  OCCUPATIONS,
  PIPELINES,
  labelOf,
} from '../../lib/labels';
import { useNav } from '../../lib/nav';
import {
  Avatar,
  Card,
  Chip,
  STATUS_LABELS,
  Section,
  Sheet,
  StatusDot,
  contactDisplayName,
  inputCls,
} from '../../components/ui';

export function ContactDetail(props: { id: string }) {
  const { pop, push } = useNav();
  const contact = useContact(props.id);
  const interactions = useInteractionsFor(props.id);
  const reminders = useReminders().filter((r) => r.contact_id === props.id && !r.done);
  const connections = useConnections().filter(
    (c) => c.contact_a === props.id || c.contact_b === props.id,
  );
  const opportunities = useOpportunities().filter((o) => o.contact_id === props.id);
  const valueLogs = useValueLogs().filter((v) => v.contact_id === props.id);
  const contacts = useContacts();
  const profile = useProfile();

  const [showSuggestions, setShowSuggestions] = useState(false);
  const [reminderDraft, setReminderDraft] = useState('');
  const [giftDraft, setGiftDraft] = useState('');
  const [valueDraft, setValueDraft] = useState('');
  const [oppDraft, setOppDraft] = useState('');
  const [connectDraft, setConnectDraft] = useState('');

  const past = useMemo(() => interactions.filter((i) => !i.planned), [interactions]);
  const last = past[0] ?? null;

  if (!contact || contact.deleted) return null;

  const status = contactStatus(contact, last?.date ?? null);
  const warmth = warmthScore(contact, interactions, profile.interests);
  const reciprocity = computeReciprocity(past);
  const sharedInterests = contact.interests.filter((i) =>
    profile.interests.some((mine) => mine.toLowerCase().trim() === i.toLowerCase().trim()),
  );
  const staleDays = daysAgo(contact.updated_at);

  const details: [string, string][] = [];
  if (contact.circle === 'family' && contact.family_role) {
    details.push(['Relative', labelOf(FAMILY_ROLES, contact.family_role)]);
  }
  if (contact.occupation) details.push(['Occupation', labelOf(OCCUPATIONS, contact.occupation)]);
  if (contact.education || contact.education_level) {
    details.push(
      ['Education', [labelOf(EDUCATION_LEVELS, contact.education_level), contact.education].filter(Boolean).join(' · ')],
    );
  }
  if (contact.birthday) {
    const age = ageFromBirthday(contact.birthday);
    details.push([
      'Birthday',
      `${formatDate(contact.birthday)}${age != null && !contact.deceased ? ` (${age})` : ''}`,
    ]);
  }
  if (contact.deceased && contact.deceased_date) {
    details.push(['Passed away', formatDate(contact.deceased_date)]);
  }
  if (contact.city) {
    details.push([
      'Lives in',
      `${contact.city}${contact.country ? `, ${countryName(contact.country)}` : ''}`,
    ]);
  }
  if (contact.origin_city) {
    details.push([
      'From',
      `${contact.origin_city}${contact.origin_country ? `, ${countryName(contact.origin_country)}` : ''}`,
    ]);
  }
  if (contact.deceased && contact.phone) details.push(['Phone', contact.phone]);
  if (contact.deceased && contact.email) details.push(['Email', contact.email]);
  if (contact.family_notes) details.push(['Family', contact.family_notes]);
  if (contact.circle !== 'family' && (contact.met_place || contact.met_context || contact.met_date)) {
    details.push([
      'Met',
      [contact.met_place, contact.met_context, contact.met_date ? formatDate(contact.met_date) : null]
        .filter(Boolean)
        .join(' · '),
    ]);
  }
  if (contact.introduced_by) details.push(['Introduced by', contact.introduced_by]);
  if (contact.link_type) details.push(['Link', labelOf(LINK_TYPES, contact.link_type)]);
  if (contact.goal || contact.goal_type) {
    details.push([
      'Goal',
      [labelOf(GOAL_TYPES, contact.goal_type), contact.goal].filter(Boolean).join(' — '),
    ]);
  }
  if (contact.gift_notes) details.push(['Gift notes', contact.gift_notes]);

  const addGift = async (direction: Gift['direction']) => {
    if (!giftDraft.trim()) return;
    const gift: Gift = { direction, what: giftDraft.trim(), date: todayYmd() };
    await updateContact(contact.id, { gifts: [...contact.gifts, gift] });
    setGiftDraft('');
  };

  return (
    <Sheet
      title={contactDisplayName(contact)}
      onClose={pop}
      wide
      action={
        <button
          type="button"
          onClick={() => push({ kind: 'edit-contact', id: contact.id })}
          className="font-medium"
        >
          Edit
        </button>
      }
    >
      <div className="mb-6 flex items-center gap-4">
        <Avatar contact={contact} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-lg font-semibold leading-tight">{contactDisplayName(contact)}</div>
          {(contact.job || contact.company || contact.occupation) && (
            <div className="mt-0.5 text-sm text-muted">
              {[contact.job, contact.company].filter(Boolean).join(' · ') ||
                labelOf(OCCUPATIONS, contact.occupation)}
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs text-muted">
            <StatusDot status={status} />
            <span>{STATUS_LABELS[status]}</span>
            {!contact.deceased && <span>· {warmth} warmth</span>}
            {contact.privacy !== 'normal' && <span>· {contact.privacy}</span>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <Chip label={labelOf(CIRCLES, contact.circle)} />
            {contact.energy && <Chip label={labelOf(ENERGIES, contact.energy)} />}
            {contact.pipeline && <Chip label={labelOf(PIPELINES, contact.pipeline)} />}
          </div>
        </div>
      </div>

      {contact.deceased && (
        <Card className="mb-6 border-l-2 border-l-muted">
          <p className="text-xs leading-relaxed text-muted">
            In memory{contact.deceased_date ? ` · ${formatDate(contact.deceased_date)}` : ''}. Their
            profile stays here, untouched and editable. Racine will not suggest reaching out.
          </p>
        </Card>
      )}

      {(contact.phone || contact.email) && !contact.deceased && (
        <div className="mb-4 flex flex-wrap gap-2">
          {contact.phone && (
            <a
              href={`tel:${contact.phone.replace(/\s/g, '')}`}
              className="rounded-lg border border-line px-3 py-2 text-xs"
            >
              {contact.phone}
            </a>
          )}
          {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              className="rounded-lg border border-line px-3 py-2 text-xs"
            >
              {contact.email}
            </a>
          )}
        </div>
      )}

      <div className="mb-7 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => push({ kind: 'log', contactId: contact.id })}
          className="rounded-lg bg-ink py-2.5 text-xs font-medium text-page"
        >
          Log
        </button>
        <button
          type="button"
          onClick={() => push({ kind: 'prepare', id: contact.id })}
          className="rounded-lg border border-line py-2.5 text-xs"
        >
          Prepare
        </button>
        <button
          type="button"
          onClick={() => setShowSuggestions((s) => !s)}
          className="rounded-lg border border-line py-2.5 text-xs"
          disabled={contact.deceased}
        >
          Ideas
        </button>
      </div>

      {staleDays > 180 && !contact.deceased && (
        <Card className="mb-6 border-l-2 border-l-warn">
          <div className="text-sm">
            This profile has not changed in {Math.floor(staleDays / 30)} months. Still accurate?
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void saveContact({ ...contact }, false)}
              className="rounded-md border border-line px-3 py-1.5 text-2xs"
            >
              Still accurate
            </button>
            <button
              type="button"
              onClick={() => push({ kind: 'edit-contact', id: contact.id })}
              className="rounded-md border border-line px-3 py-1.5 text-2xs"
            >
              Update
            </button>
          </div>
        </Card>
      )}

      {last && (
        <Card className="mb-6">
          <div className="text-2xs uppercase tracking-[0.1em] text-muted">
            Last exchange · {timeAgo(last.date)}
          </div>
          <div className="mt-1.5 text-sm">
            {last.summary || last.notes || labelOf(INTERACTION_TYPES, last.type)}
          </div>
          {(contact.last_topic || last.summary) && !contact.deceased && (
            <div className="mt-2 text-2xs text-muted">
              Next: ask how “{(last.summary || contact.last_topic)!.slice(0, 60)}” turned out.
            </div>
          )}
        </Card>
      )}

      {showSuggestions && !contact.deceased && (
        <Section title="Reach-out ideas">
          <div className="space-y-1.5">
            {followUpSuggestions(contact, last).map((s, i) => (
              <Card key={i}>
                <div className="text-2xs text-muted">{s.reason}</div>
                <div className="mt-1.5 text-sm leading-relaxed">{s.message}</div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(s.message)}
                  className="mt-2 text-2xs text-muted underline"
                >
                  Copy
                </button>
              </Card>
            ))}
            <Card>
              <div className="text-2xs uppercase tracking-[0.1em] text-muted">Pretexts</div>
              <ul className="mt-1.5 space-y-1 text-sm">
                {reconnectPretexts(contact).map((p, i) => (
                  <li key={i} className="text-muted">
                    {p}
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <div className="text-2xs uppercase tracking-[0.1em] text-muted">Activity ideas</div>
              <ul className="mt-1.5 space-y-1 text-sm">
                {activityIdeas(contact).map((a, i) => (
                  <li key={i} className="text-muted">
                    {a}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Section>
      )}

      {sharedInterests.length > 0 && (
        <Section title="In common with you">
          <Card>
            <div className="flex flex-wrap gap-1">
              {sharedInterests.map((i) => (
                <Chip key={i} label={i} />
              ))}
            </div>
          </Card>
        </Section>
      )}

      {details.length > 0 && (
        <Section title="Details">
          <Card>
            <dl className="space-y-2.5">
              {details.map(([label, value]) => (
                <div key={label} className="flex gap-3 text-sm">
                  <dt className="w-24 shrink-0 text-2xs uppercase tracking-[0.08em] text-muted">
                    {label}
                  </dt>
                  <dd className="min-w-0 flex-1">{value}</dd>
                </div>
              ))}
              {contact.links.length > 0 && (
                <div className="flex gap-3 text-sm">
                  <dt className="w-24 shrink-0 text-2xs uppercase tracking-[0.08em] text-muted">
                    Links
                  </dt>
                  <dd className="flex min-w-0 flex-1 flex-wrap gap-2">
                    {contact.links.map((l) => (
                      <a
                        key={l.url}
                        href={l.url.startsWith('http') ? l.url : `https://${l.url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        {l.label}
                      </a>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
            {(contact.interests.length > 0 || contact.tags.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-1 border-t border-line pt-3">
                {contact.interests.map((i) => (
                  <Chip key={`i-${i}`} label={i} />
                ))}
                {contact.tags.map((t) => (
                  <Chip key={`t-${t}`} label={`#${t}`} />
                ))}
              </div>
            )}
            {contact.notes && (
              <p className="mt-4 whitespace-pre-wrap border-t border-line pt-3 text-sm leading-relaxed text-muted">
                {contact.notes}
              </p>
            )}
          </Card>
        </Section>
      )}

      {reciprocity.me + reciprocity.them >= 3 && (
        <Section title="Reciprocity">
          <Card>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-soft">
              <div
                className="bg-ink"
                style={{ width: `${(reciprocity.me / (reciprocity.me + reciprocity.them)) * 100}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-2xs text-muted">
              <span>You reached out ({Math.round(reciprocity.me)})</span>
              <span>They did ({Math.round(reciprocity.them)})</span>
            </div>
            {reciprocity.balance < -0.6 && (
              <div className="mt-2 text-2xs text-muted">
                You are carrying this one — it is fine to let them come to you.
              </div>
            )}
          </Card>
        </Section>
      )}

      <div className="masonry">
      <Section title="Reminders">
        <div className="space-y-1.5">
          {reminders.map((r) => (
            <Card key={r.id}>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.title}</div>
                  <div className="text-2xs text-muted">
                    {r.kind.replace(/_/g, ' ')} · {formatDate(r.due_date)}
                    {r.repeat_days ? ` · every ${r.repeat_days} days` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void completeReminder(r)}
                  className="rounded-md border border-line px-2.5 py-1 text-2xs"
                >
                  Done
                </button>
              </div>
            </Card>
          ))}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="New reminder…"
              value={reminderDraft}
              onChange={(e) => setReminderDraft(e.target.value)}
            />
            <button
              type="button"
              disabled={!reminderDraft.trim()}
              onClick={async () => {
                const isRitual = /every|chaque|tous les/i.test(reminderDraft);
                await saveReminder(
                  blankReminder({
                    contact_id: contact.id,
                    title: reminderDraft.trim(),
                    kind: isRitual ? 'ritual' : 'manual',
                    repeat_days: isRitual ? 7 : null,
                    due_date: addDays(todayYmd(), isRitual ? 7 : 1),
                  }),
                  true,
                );
                setReminderDraft('');
              }}
              className="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25"
            >
              Add
            </button>
          </div>
        </div>
      </Section>

      <Section title="Gifts">
        <Card>
          {contact.gifts.length > 0 && (
            <ul className="mb-3 space-y-1.5 text-sm">
              {contact.gifts.map((g, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    <span className="text-2xs uppercase tracking-[0.08em] text-muted">
                      {g.direction === 'given' ? 'Gave' : 'Got'}
                    </span>{' '}
                    {g.what}
                  </span>
                  <span className="text-2xs text-muted">{formatDate(g.date)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Gift…"
              value={giftDraft}
              onChange={(e) => setGiftDraft(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void addGift('given')}
              className="whitespace-nowrap rounded-lg border border-line px-3 text-2xs"
            >
              Gave
            </button>
            <button
              type="button"
              onClick={() => void addGift('received')}
              className="whitespace-nowrap rounded-lg border border-line px-3 text-2xs"
            >
              Got
            </button>
          </div>
        </Card>
      </Section>

      <Section title="Value exchanged">
        <Card>
          {valueLogs.length > 0 && (
            <ul className="mb-3 space-y-1.5 text-sm">
              {valueLogs.map((v) => (
                <li key={v.id} className="flex justify-between gap-2">
                  <span>
                    <span className="text-2xs uppercase tracking-[0.08em] text-muted">
                      {v.direction === 'given' ? 'Gave' : 'Received'}
                    </span>{' '}
                    {v.what}
                  </span>
                  <span className="text-2xs text-muted">{formatDate(v.date)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Intro, advice, referral…"
              value={valueDraft}
              onChange={(e) => setValueDraft(e.target.value)}
            />
            <button
              type="button"
              onClick={async () => {
                if (!valueDraft.trim()) return;
                await saveValueLog(
                  blankValueLog(contact.id, { what: valueDraft.trim(), direction: 'given' }),
                  true,
                );
                setValueDraft('');
              }}
              className="whitespace-nowrap rounded-lg border border-line px-3 text-2xs"
            >
              Gave
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!valueDraft.trim()) return;
                await saveValueLog(
                  blankValueLog(contact.id, { what: valueDraft.trim(), direction: 'received' }),
                  true,
                );
                setValueDraft('');
              }}
              className="whitespace-nowrap rounded-lg border border-line px-3 text-2xs"
            >
              Got
            </button>
          </div>
        </Card>
      </Section>

      <Section title="Opportunities">
        <Card>
          {opportunities.length > 0 && (
            <ul className="mb-3 space-y-2 text-sm">
              {opportunities.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    {o.title} <span className="text-2xs text-muted">({o.opp_type})</span>
                  </span>
                  <select
                    className="rounded-md border border-line bg-transparent px-1.5 py-0.5 text-2xs"
                    value={o.status}
                    onChange={(e) =>
                      void saveOpportunity(
                        { ...o, status: e.target.value as OpportunityRow['status'] },
                        false,
                      )
                    }
                  >
                    <option value="open">open</option>
                    <option value="active">active</option>
                    <option value="won">won</option>
                    <option value="lost">lost</option>
                  </select>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Job, mission, client…"
              value={oppDraft}
              onChange={(e) => setOppDraft(e.target.value)}
            />
            <button
              type="button"
              disabled={!oppDraft.trim()}
              onClick={async () => {
                await saveOpportunity(blankOpportunity(contact.id, { title: oppDraft.trim() }), true);
                setOppDraft('');
              }}
              className="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25"
            >
              Add
            </button>
          </div>
        </Card>
      </Section>

      <Section title="Knows">
        <Card>
          {connections.length > 0 && (
            <ul className="mb-3 space-y-2 text-sm">
              {connections.map((cn) => {
                const otherId = cn.contact_a === contact.id ? cn.contact_b : cn.contact_a;
                const other = contacts.find((c) => c.id === otherId);
                if (!other) return null;
                return (
                  <li key={cn.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left underline"
                      onClick={() => push({ kind: 'contact', id: other.id })}
                    >
                      {contactDisplayName(other)}
                      <span className="ml-1.5 text-2xs text-muted no-underline">
                        {cn.kind.replace(/_/g, ' ')}
                      </span>
                    </button>
                    {cn.kind === 'introduced' && !cn.followed_up && (
                      <button
                        type="button"
                        onClick={() => void saveConnection({ ...cn, followed_up: true }, false)}
                        className="whitespace-nowrap rounded-md border border-line px-2 py-1 text-2xs"
                      >
                        Intro follow-up
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex gap-2">
            <select
              className={inputCls}
              value={connectDraft}
              onChange={(e) => setConnectDraft(e.target.value)}
            >
              <option value="">Link to another person…</option>
              {contacts
                .filter((c) => c.id !== contact.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {contactDisplayName(c)}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!connectDraft}
              onClick={async () => {
                await saveConnection(blankConnection(contact.id, connectDraft), true);
                setConnectDraft('');
              }}
              className="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25"
            >
              Link
            </button>
          </div>
        </Card>
      </Section>

      <Section title="Timeline">
        {interactions.length === 0 ? (
          <Card>
            <div className="text-sm text-muted">No interactions logged yet.</div>
          </Card>
        ) : (
          <div className="space-y-1.5">
            {interactions.map((i) => (
              <Card key={i.id}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm">
                      {i.summary || labelOf(INTERACTION_TYPES, i.type)}
                      {i.planned && (
                        <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-2xs text-muted">
                          planned
                        </span>
                      )}
                      {i.needs_reply && (
                        <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-2xs text-muted">
                          awaiting reply
                        </span>
                      )}
                    </div>
                    {i.notes && (
                      <div className="mt-1 whitespace-pre-wrap text-2xs leading-relaxed text-muted">
                        {i.notes}
                      </div>
                    )}
                    <div className="mt-1 text-2xs text-muted opacity-70">
                      {labelOf(INTERACTION_TYPES, i.type)} · {formatDate(i.date)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this entry?')) void softDelete('interaction', i.id);
                    }}
                    className="text-2xs text-muted"
                  >
                    Remove
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>
      </div>
    </Sheet>
  );
}

export type { ContactRow };
