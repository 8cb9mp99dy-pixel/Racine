import { useMemo, useState } from 'react';
import { useAllInteractions, useContacts, useLastInteractionMap, useProfile } from '../../lib/hooks';
import { matchGoal, SUGGESTED_GOALS } from '../../lib/logic/goals';
import { contactStatus } from '../../lib/logic/status';
import { setProfile } from '../../lib/settings';
import { useNav } from '../../lib/nav';
import {
  Avatar,
  Card,
  EmptyState,
  Section,
  StatusDot,
  contactDisplayName,
  inputCls,
} from '../../components/ui';

/**
 * Networking with a purpose: for each thing you want your network to help
 * with, who can — and when nobody can, that is the gap worth filling.
 */
export function GoalsView() {
  const profile = useProfile();
  const contacts = useContacts();
  const interactions = useAllInteractions();
  const lastMap = useLastInteractionMap();
  const { openContact } = useNav();
  const [draft, setDraft] = useState('');

  const byContact = useMemo(() => {
    const map = new Map<string, typeof interactions>();
    for (const i of interactions) {
      const list = map.get(i.contact_id) ?? [];
      list.push(i);
      map.set(i.contact_id, list);
    }
    return map;
  }, [interactions]);

  const save = (goals: string[]) => void setProfile({ ...profile, goals });
  const add = (goal: string) => {
    const g = goal.trim();
    if (!g || profile.goals.some((x) => x.toLowerCase() === g.toLowerCase())) return;
    save([...profile.goals, g]);
    setDraft('');
  };

  return (
    <div>
      <Card className="mb-6">
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="What should your network help with? “Explore fintech”"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add(draft)}
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={() => add(draft)}
            className="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25"
          >
            Add
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTED_GOALS.filter(
            (g) => !profile.goals.some((x) => x.toLowerCase() === g.toLowerCase()),
          ).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => add(g)}
              className="rounded-full border border-dashed border-line px-2.5 py-1 text-2xs text-muted"
            >
              + {g}
            </button>
          ))}
        </div>
      </Card>

      {profile.goals.length === 0 ? (
        <EmptyState
          title="No goals yet"
          hint="Add one above — Racine will show who in your network can help, and where you have nobody yet."
        />
      ) : (
        <div className="masonry">
          {profile.goals.map((goal) => {
            const matches = matchGoal(goal, contacts, byContact, profile.city);
            const isLocal = /local|nearby|my city/i.test(goal);
            const needsCity = isLocal && !profile.city.trim();
            return (
              <Section
                key={goal}
                title={`${goal} · ${matches.length}`}
                action={
                  <button
                    type="button"
                    onClick={() => save(profile.goals.filter((g) => g !== goal))}
                    className="text-2xs text-muted underline"
                  >
                    Remove
                  </button>
                }
              >
                {matches.length === 0 ? (
                  <Card>
                    <p className="text-xs leading-relaxed text-muted">
                      {needsCity
                        ? 'Set your city in Review → Settings to see who is near you.'
                        : isLocal
                          ? `Nobody you know lives in ${profile.city.trim()} yet — every coffee nearby counts.`
                          : /mentor/i.test(goal)
                          ? 'Nobody is marked as a mentor yet. Set “Link type → Mentor” on a profile, or this is the gap to work on.'
                          : 'Nobody in your network matches yet — a gap worth filling. Tags, jobs and notes are what this searches.'}
                    </p>
                  </Card>
                ) : (
                  <div className="space-y-1.5">
                    {matches.slice(0, 6).map(({ contact, why }) => (
                      <Card key={contact.id} onClick={() => openContact(contact.id)}>
                        <div className="flex items-center gap-3">
                          <Avatar contact={contact} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <StatusDot
                                status={contactStatus(contact, lastMap.get(contact.id)?.date ?? null)}
                              />
                              <span className="truncate text-sm">{contactDisplayName(contact)}</span>
                            </div>
                            <div className="truncate text-2xs text-muted">{why}</div>
                          </div>
                        </div>
                      </Card>
                    ))}
                    {matches.length > 6 && (
                      <p className="px-0.5 text-2xs text-muted">and {matches.length - 6} more</p>
                    )}
                  </div>
                )}
              </Section>
            );
          })}
        </div>
      )}
    </div>
  );
}
