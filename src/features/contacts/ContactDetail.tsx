import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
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
import { db, type ContactRow, type Gift, type OpportunityRow } from '../../lib/db';
import { addDays, ageFromBirthday, daysAgo, formatDate, timeAgo, todayYmd } from '../../lib/dates';
import { useConnections, useContacts, useInteractionsFor, useProfile, useReminders, useValueLogs, useOpportunities } from '../../lib/hooks';
import { contactStatus } from '../../lib/logic/status';
import { activityIdeas, followUpSuggestions, reconnectPretexts } from '../../lib/logic/suggestions';
import { computeReciprocity, warmthScore } from '../../lib/logic/warmth';
import { countryName } from '../../lib/geo';
import { useNav } from '../../lib/nav';
import { Avatar, Card, Chip, Section, Sheet, STATUS_LABELS, StatusDot, contactDisplayName, inputCls } from '../../components/ui';

export function ContactDetail(props: { id: string }) {
  const { pop, push } = useNav();
  const contact = useLiveQuery(async () => db.contact.get(props.id), [props.id]);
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
  if (contact.birthday) {
    const age = ageFromBirthday(contact.birthday);
    details.push(['Birthday', `${formatDate(contact.birthday)}${age != null ? ` (${age})` : ''}`]);
  }
  if (contact.city) details.push(['Lives in', `${contact.city}${contact.country ? `, ${countryName(contact.country)}` : ''}`]);
  if (contact.origin_city) details.push(['From', `${contact.origin_city}${contact.origin_country ? `, ${countryName(contact.origin_country)}` : ''}`]);
  if (contact.education) details.push(['Education', contact.education]);
  if (contact.family_notes) details.push(['Family', contact.family_notes]);
  if (contact.met_place || contact.met_context || contact.met_date) {
    details.push([
      'Met',
      [contact.met_place, contact.met_context, contact.met_date ? formatDate(contact.met_date) : null]
        .filter(Boolean)
        .join(' · '),
    ]);
  }
  if (contact.introduced_by) details.push(['Introduced by', contact.introduced_by]);
  if (contact.goal || contact.goal_type) {
    details.push(['Goal', [goalLabel(contact), contact.goal].filter(Boolean).join(' — ')]);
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
      action={
        <button
          type="button"
          onClick={() => push({ kind: 'edit-contact', id: contact.id })}
          className="font-semibold text-accent-600 dark:text-accent-400"
        >
          Edit
        </button>
      }
    >
      {/* Header */}
      <div className="mb-4 flex items-center gap-4">
        <Avatar contact={contact} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-lg font-bold leading-tight">{contactDisplayName(contact)}</div>
          {(contact.job || contact.company) && (
            <div className="text-sm text-gray-600 dark:text-gray-300">
              {[contact.job, contact.company].filter(Boolean).join(' @ ')}
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
            <StatusDot status={status} />
            <span>{STATUS_LABELS[status]}</span>
            <span>· {warmth}° warmth</span>
            {contact.privacy !== 'normal' && <span>· 🔒 {contact.privacy}</span>}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <Chip label={circleLabel(contact)} />
            {contact.energy && <Chip label={energyLabel(contact)} />}
            {contact.pipeline && <Chip label={pipelineLabel(contact)} tone="accent" />}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => push({ kind: 'log', contactId: contact.id })}
          className="rounded-xl bg-accent-600 py-2.5 text-sm font-semibold text-white"
        >
          + Log
        </button>
        <button
          type="button"
          onClick={() => push({ kind: 'prepare', id: contact.id })}
          className="rounded-xl bg-gray-900 py-2.5 text-sm font-semibold text-white dark:bg-gray-100 dark:text-gray-900"
        >
          Prepare
        </button>
        <button
          type="button"
          onClick={() => setShowSuggestions((s) => !s)}
          className="rounded-xl border border-gray-300 py-2.5 text-sm font-medium dark:border-gray-700"
        >
          💡 Ideas
        </button>
      </div>

      {/* Stale-profile nudge */}
      {staleDays > 180 && (
        <Card className="mb-4 border-l-4 border-amber-400">
          <div className="text-sm">
            This file hasn't changed in {Math.floor(staleDays / 30)} months — job, city, situation
            still accurate?
          </div>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void saveContact({ ...contact }, false)}
              className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
            >
              Still accurate ✓
            </button>
            <button
              type="button"
              onClick={() => push({ kind: 'edit-contact', id: contact.id })}
              className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium dark:bg-gray-800"
            >
              Update it
            </button>
          </div>
        </Card>
      )}

      {/* Last exchange */}
      {last && (
        <Card className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">
            Last exchange · {timeAgo(last.date)}
          </div>
          <div className="mt-1 text-sm">{last.summary || last.notes || interactionLabel(last.type)}</div>
          {(contact.last_topic || last.summary) && (
            <div className="mt-1.5 text-xs text-accent-600 dark:text-accent-400">
              → Next: ask how “{(last.summary || contact.last_topic)!.slice(0, 60)}” turned out
            </div>
          )}
        </Card>
      )}

      {/* Suggestions */}
      {showSuggestions && (
        <Section title="Reach-out ideas">
          <div className="space-y-2">
            {followUpSuggestions(contact, last).map((s, i) => (
              <Card key={i}>
                <div className="text-xs text-gray-500">{s.reason}</div>
                <div className="mt-1 text-sm">“{s.message}”</div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(s.message)}
                  className="mt-1.5 text-xs font-medium text-accent-600 dark:text-accent-400"
                >
                  Copy
                </button>
              </Card>
            ))}
            <Card>
              <div className="text-xs font-semibold text-gray-500">Pretexts to reconnect</div>
              <ul className="mt-1 list-inside list-disc text-sm text-gray-700 dark:text-gray-300">
                {reconnectPretexts(contact).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </Card>
            <Card>
              <div className="text-xs font-semibold text-gray-500">Activity ideas</div>
              <ul className="mt-1 list-inside list-disc text-sm text-gray-700 dark:text-gray-300">
                {activityIdeas(contact).map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </Card>
          </div>
        </Section>
      )}

      {/* Common ground */}
      {sharedInterests.length > 0 && (
        <Card className="mb-4">
          <div className="text-xs font-semibold text-gray-500">In common with you</div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {sharedInterests.map((i) => (
              <Chip key={i} label={`✨ ${i}`} />
            ))}
          </div>
        </Card>
      )}

      {/* Details */}
      {details.length > 0 && (
        <Section title="Details">
          <Card>
            <dl className="space-y-2">
              {details.map(([label, value]) => (
                <div key={label} className="flex gap-3 text-sm">
                  <dt className="w-24 shrink-0 text-gray-500">{label}</dt>
                  <dd className="min-w-0 flex-1">{value}</dd>
                </div>
              ))}
              {contact.links.length > 0 && (
                <div className="flex gap-3 text-sm">
                  <dt className="w-24 shrink-0 text-gray-500">Links</dt>
                  <dd className="flex min-w-0 flex-1 flex-wrap gap-2">
                    {contact.links.map((l) => (
                      <a
                        key={l.url}
                        href={l.url.startsWith('http') ? l.url : `https://${l.url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent-600 underline dark:text-accent-400"
                      >
                        {l.label}
                      </a>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
            {(contact.interests.length > 0 || contact.tags.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-1">
                {contact.interests.map((i) => (
                  <Chip key={`i-${i}`} label={i} />
                ))}
                {contact.tags.map((t) => (
                  <Chip key={`t-${t}`} label={`#${t}`} />
                ))}
              </div>
            )}
            {contact.notes && (
              <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                {contact.notes}
              </p>
            )}
          </Card>
        </Section>
      )}

      {/* Reciprocity */}
      {reciprocity.me + reciprocity.them >= 3 && (
        <Card className="mb-4">
          <div className="text-xs font-semibold text-gray-500">Reciprocity</div>
          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className="bg-accent-500"
              style={{ width: `${(reciprocity.me / (reciprocity.me + reciprocity.them)) * 100}%` }}
            />
            <div className="flex-1 bg-emerald-400" />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-gray-500">
            <span>You initiate ({Math.round(reciprocity.me)})</span>
            <span>They initiate ({Math.round(reciprocity.them)})</span>
          </div>
          {reciprocity.balance < -0.6 && (
            <div className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              You're carrying this one — maybe let them come to you.
            </div>
          )}
        </Card>
      )}

      {/* Reminders */}
      <Section title="Reminders">
        <div className="space-y-2">
          {reminders.map((r) => (
            <Card key={r.id}>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.title}</div>
                  <div className="text-xs text-gray-500">
                    {r.kind} · due {formatDate(r.due_date)}
                    {r.repeat_days ? ` · every ${r.repeat_days}d` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void completeReminder(r)}
                  className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                >
                  ✓
                </button>
              </div>
            </Card>
          ))}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="New reminder… (e.g. “call every Sunday”)"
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
              className="rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </div>
      </Section>

      {/* Gifts */}
      <Section title="Gifts">
        <Card>
          {contact.gifts.length > 0 && (
            <ul className="mb-2 space-y-1 text-sm">
              {contact.gifts.map((g, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {g.direction === 'given' ? '🎁→' : '→🎁'} {g.what}
                  </span>
                  <span className="text-xs text-gray-500">{formatDate(g.date)}</span>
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
            <button type="button" onClick={() => void addGift('given')} className="whitespace-nowrap rounded-xl bg-gray-100 px-3 text-xs font-medium dark:bg-gray-800">
              Given
            </button>
            <button type="button" onClick={() => void addGift('received')} className="whitespace-nowrap rounded-xl bg-gray-100 px-3 text-xs font-medium dark:bg-gray-800">
              Received
            </button>
          </div>
        </Card>
      </Section>

      {/* Value log */}
      <Section title="Value exchanged (intros, advice, favors)">
        <Card>
          {valueLogs.length > 0 && (
            <ul className="mb-2 space-y-1 text-sm">
              {valueLogs.map((v) => (
                <li key={v.id} className="flex justify-between gap-2">
                  <span>
                    {v.direction === 'given' ? '🫱 Gave' : '🫲 Received'}: {v.what}
                  </span>
                  <span className="text-xs text-gray-500">{formatDate(v.date)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="e.g. “intro to Sarah”, “CV review”…"
              value={valueDraft}
              onChange={(e) => setValueDraft(e.target.value)}
            />
            <button
              type="button"
              onClick={async () => {
                if (!valueDraft.trim()) return;
                await saveValueLog(blankValueLog(contact.id, { what: valueDraft.trim(), direction: 'given' }), true);
                setValueDraft('');
              }}
              className="whitespace-nowrap rounded-xl bg-gray-100 px-3 text-xs font-medium dark:bg-gray-800"
            >
              Gave
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!valueDraft.trim()) return;
                await saveValueLog(blankValueLog(contact.id, { what: valueDraft.trim(), direction: 'received' }), true);
                setValueDraft('');
              }}
              className="whitespace-nowrap rounded-xl bg-gray-100 px-3 text-xs font-medium dark:bg-gray-800"
            >
              Got
            </button>
          </div>
        </Card>
      </Section>

      {/* Opportunities */}
      <Section title="Opportunities">
        <Card>
          {opportunities.length > 0 && (
            <ul className="mb-2 space-y-1.5 text-sm">
              {opportunities.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    {o.title} <span className="text-xs text-gray-500">({o.opp_type})</span>
                  </span>
                  <select
                    className="rounded-lg border border-gray-200 bg-transparent px-1 py-0.5 text-xs dark:border-gray-700"
                    value={o.status}
                    onChange={(e) =>
                      void saveOpportunity({ ...o, status: e.target.value as OpportunityRow['status'] }, false)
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
              placeholder="Link an opportunity (job, mission, client…)"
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
              className="rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </Card>
      </Section>

      {/* Connections */}
      <Section title="Knows">
        <Card>
          {connections.length > 0 && (
            <ul className="mb-2 space-y-1.5 text-sm">
              {connections.map((cn) => {
                const otherId = cn.contact_a === contact.id ? cn.contact_b : cn.contact_a;
                const other = contacts.find((c) => c.id === otherId);
                if (!other) return null;
                return (
                  <li key={cn.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-accent-600 dark:text-accent-400"
                      onClick={() => push({ kind: 'contact', id: other.id })}
                    >
                      {contactDisplayName(other)}
                      <span className="ml-1 text-xs text-gray-500">({cn.kind.replace(/_/g, ' ')})</span>
                    </button>
                    {cn.kind === 'introduced' && !cn.followed_up && (
                      <button
                        type="button"
                        onClick={() => void saveConnection({ ...cn, followed_up: true }, false)}
                        className="whitespace-nowrap rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                        title="Ask whether the intro was useful"
                      >
                        Intro follow-up?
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
              className="rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Link
            </button>
          </div>
        </Card>
      </Section>

      {/* Timeline */}
      <Section title="Timeline">
        {interactions.length === 0 ? (
          <Card>
            <div className="text-sm text-gray-500">No interactions logged yet.</div>
          </Card>
        ) : (
          <div className="space-y-2">
            {interactions.map((i) => (
              <Card key={i.id}>
                <div className="flex items-start gap-2">
                  <span className="text-base">{interactionIcon(i.type)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm">
                      {i.summary || interactionLabel(i.type)}
                      {i.planned && (
                        <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                          planned
                        </span>
                      )}
                      {i.needs_reply && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                          awaiting reply
                        </span>
                      )}
                    </div>
                    {i.notes && (
                      <div className="mt-0.5 whitespace-pre-wrap text-xs text-gray-500">{i.notes}</div>
                    )}
                    <div className="mt-0.5 text-[10px] text-gray-400">{formatDate(i.date)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this entry?')) void softDelete('interaction', i.id);
                    }}
                    className="text-xs text-gray-300 dark:text-gray-600"
                  >
                    ✕
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </Sheet>
  );
}

function circleLabel(c: ContactRow): string {
  return { family: '👨‍👩‍👧 Family', friends: '💛 Friends', work: '💼 Work', acquaintances: '👋 Acquaintance' }[c.circle];
}
function energyLabel(c: ContactRow): string {
  return { close: 'Close', friendly: 'Friendly', professional: 'Professional', casual: 'Casual', nurture: 'To nurture' }[c.energy!];
}
function pipelineLabel(c: ContactRow): string {
  return { met: 'Met', follow_up: 'To follow up', in_discussion: 'In discussion', opportunity: 'Opportunity', established: 'Established' }[c.pipeline!];
}
function goalLabel(c: ContactRow): string | null {
  if (!c.goal_type) return null;
  return { see_again: 'See again', become_friends: 'Become friends', collaborate: 'Collaborate', keep_in_touch: 'Keep in touch' }[c.goal_type];
}
function interactionIcon(type: string): string {
  return (
    { call: '📞', message: '💬', coffee: '☕️', meetup: '🤝', event: '🎪', gift: '🎁', other: '✨' }[type] ?? '✨'
  );
}
function interactionLabel(type: string): string {
  return { call: 'Call', message: 'Message', coffee: 'Coffee', meetup: 'Met up', event: 'Event', gift: 'Gift', other: 'Interaction' }[type] ?? 'Interaction';
}
