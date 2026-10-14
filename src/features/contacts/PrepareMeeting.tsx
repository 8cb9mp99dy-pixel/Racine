import { useMemo, useState } from 'react';
import { useConnections, useContact, useContacts, useInteractionsFor, useProfile, useReminders } from '../../lib/hooks';
import { buildQuiz } from '../../lib/logic/quiz';
import { formatDate, timeAgo } from '../../lib/dates';
import { countryName } from '../../lib/geo';
import { OCCUPATIONS, labelOf } from '../../lib/labels';
import { useNav } from '../../lib/nav';
import { Card, Chip, Section, Sheet, contactDisplayName } from '../../components/ui';

/** "Before you see them": one screen — summary, open threads, guide questions, self-quiz. */
export function PrepareMeeting(props: { id: string }) {
  const { pop } = useNav();
  const contact = useContact(props.id);
  const interactions = useInteractionsFor(props.id);
  const reminders = useReminders().filter((r) => r.contact_id === props.id && !r.done);
  const connections = useConnections();
  const contacts = useContacts();
  const profile = useProfile();
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  const past = useMemo(() => interactions.filter((i) => !i.planned), [interactions]);
  const quiz = useMemo(() => (contact ? buildQuiz(contact, past) : []), [contact, past]);

  if (!contact) return null;
  const last = past[0] ?? null;

  const mutuals = connections
    .filter((c) => c.contact_a === contact.id || c.contact_b === contact.id)
    .map((c) => contacts.find((p) => p.id === (c.contact_a === contact.id ? c.contact_b : c.contact_a)))
    .filter(Boolean);

  const sharedInterests = contact.interests.filter((i) =>
    profile.interests.some((mine) => mine.toLowerCase().trim() === i.toLowerCase().trim()),
  );

  const guideQuestions: string[] = [];
  if (last?.summary) guideQuestions.push(`How did “${last.summary}” go?`);
  if (contact.last_topic && contact.last_topic !== last?.summary) {
    guideQuestions.push(`Any news about ${contact.last_topic.toLowerCase()}?`);
  }
  for (const r of reminders) {
    guideQuestions.push(r.kind === 'promise' ? `You promised: ${r.title}` : `On your list: ${r.title}`);
  }
  if (contact.job) guideQuestions.push(`How are things at ${contact.company ?? 'work'}?`);
  if (contact.education && (contact.occupation === 'student' || contact.occupation === 'minor')) {
    guideQuestions.push(`How is it going at ${contact.education}?`);
  }
  if (contact.family_notes) guideQuestions.push(`Ask about family — you noted: ${contact.family_notes}`);
  if (guideQuestions.length === 0) guideQuestions.push('What have they been up to lately?');

  return (
    <Sheet title={`Before you see ${contact.nickname || contact.first_name}`} onClose={pop} wide>
      <div className="masonry">
      <Section title="At a glance">
        <Card>
          <ul className="space-y-2 text-sm">
            <li>
              <span className="font-medium">{contactDisplayName(contact)}</span>
              {contact.job
                ? ` — ${contact.job}${contact.company ? ` at ${contact.company}` : ''}`
                : contact.occupation
                  ? ` — ${labelOf(OCCUPATIONS, contact.occupation)}`
                  : ''}
            </li>
            {contact.city && (
              <li className="text-muted">
                {contact.city}
                {contact.country ? `, ${countryName(contact.country)}` : ''}
                {contact.origin_city ? ` · from ${contact.origin_city}` : ''}
              </li>
            )}
            {(contact.met_place || contact.met_context) && contact.circle !== 'family' && (
              <li className="text-muted">
                Met: {[contact.met_place, contact.met_context].filter(Boolean).join(' — ')}
                {contact.met_date ? ` (${formatDate(contact.met_date)})` : ''}
              </li>
            )}
            {last && (
              <li className="text-muted">
                Last exchange {timeAgo(last.date)}: {last.summary || last.notes || '—'}
              </li>
            )}
            {contact.interests.length > 0 && (
              <li className="text-muted">Into: {contact.interests.join(', ')}</li>
            )}
            {contact.gift_notes && <li className="text-muted">{contact.gift_notes}</li>}
          </ul>
        </Card>
      </Section>

      <Section title="Questions to ask">
        <Card>
          <ul className="space-y-1.5 text-sm">
            {guideQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </Card>
      </Section>

      {sharedInterests.length > 0 && (
        <Section title="Common ground">
          <div className="flex flex-wrap gap-1">
            {sharedInterests.map((i) => (
              <Chip key={i} label={i} />
            ))}
          </div>
        </Section>
      )}

      {mutuals.length > 0 && (
        <Section title="People in common">
          <Card>
            <div className="text-sm">{mutuals.map((m) => contactDisplayName(m!)).join(', ')}</div>
          </Card>
        </Section>
      )}

      {quiz.length > 0 && (
        <Section title="Test yourself">
          <div className="space-y-1.5">
            {quiz.map((q, i) => (
              <Card key={i}>
                <div className="text-sm">{q.question}</div>
                {revealed.has(i) ? (
                  <div className="mt-1.5 text-sm text-muted">{q.answer}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealed((s) => new Set(s).add(i))}
                    className="mt-1.5 text-2xs text-muted underline"
                  >
                    Reveal
                  </button>
                )}
              </Card>
            ))}
          </div>
        </Section>
      )}
      </div>
    </Sheet>
  );
}
