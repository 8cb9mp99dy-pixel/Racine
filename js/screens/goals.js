// Network → Goals (port of GoalsView.tsx).

import { html, on, onClick, onInput, onKeydown, raw, render } from '../ui/core.js';
import { Avatar, Card, EmptyState, Section, StatusDot, contactDisplayName, inputCls } from '../ui/components.js';
import { allInteractions, contacts, lastInteractionMap, profile as readProfile } from '../selectors.js';
import { matchGoal, SUGGESTED_GOALS } from '../lib/logic/goals.js';
import { contactStatus } from '../lib/logic/status.js';
import { setProfile } from '../lib/settings.js';
import { openContact } from '../ui/nav.js';

const state = { draft: '' };

let byContactCache = { source: null, map: new Map() };
function interactionsByContact() {
  const interactions = allInteractions();
  if (byContactCache.source === interactions) return byContactCache.map;
  const map = new Map();
  for (const i of interactions) {
    const list = map.get(i.contact_id) ?? [];
    list.push(i);
    map.set(i.contact_id, list);
  }
  byContactCache = { source: interactions, map };
  return map;
}

function save(goals) {
  void setProfile({ ...readProfile(), goals });
}

function add(goal) {
  const g = goal.trim();
  const profile = readProfile();
  if (!g || profile.goals.some((x) => x.toLowerCase() === g.toLowerCase())) return;
  save([...profile.goals, g]);
  state.draft = '';
  render();
}

on('goals.draft', (_e, el) => {
  state.draft = el.value;
  // The Add button's disabled state follows the draft.
  render();
});
on('goals.key', (event) => {
  if (event.key === 'Enter') add(state.draft);
});
on('goals.add', () => add(state.draft));
on('goals.suggest', (_e, _el, goal) => add(goal));
on('goals.remove', (_e, _el, goal) => save(readProfile().goals.filter((g) => g !== goal)));
on('goals.open', (_e, _el, id) => openContact(id));

/**
 * Networking with a purpose: for each thing you want your network to help
 * with, who can — and when nobody can, that is the gap worth filling.
 */
export function GoalsView() {
  const profile = readProfile();
  const all = contacts();
  const byContact = interactionsByContact();
  const lastMap = lastInteractionMap();

  return html`<div>
    ${Card(
      { className: 'mb-6' },
      html`<div class="flex gap-2">
          <input class="${inputCls}" data-key="goals-draft" placeholder="What should your network help with? “Explore fintech”" value="${state.draft}" ${onInput('goals.draft')} ${onKeydown('goals.key')}>
          <button type="button" ${state.draft.trim() ? '' : raw('disabled')} ${onClick('goals.add')} class="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25">
            Add
          </button>
        </div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          ${SUGGESTED_GOALS.filter((g) => !profile.goals.some((x) => x.toLowerCase() === g.toLowerCase())).map(
            (g) => html`<button type="button" ${onClick('goals.suggest', g)} class="rounded-full border border-dashed border-line px-2.5 py-1 text-2xs text-muted">
              + ${g}
            </button>`,
          )}
        </div>`,
    )}

    ${profile.goals.length === 0
      ? EmptyState({
          title: 'No goals yet',
          hint: 'Add one above — Racine will show who in your network can help, and where you have nobody yet.',
        })
      : html`<div class="masonry">
          ${profile.goals.map((goal) => {
            const matches = matchGoal(goal, all, byContact, profile.city);
            const isLocal = /local|nearby|my city/i.test(goal);
            const needsCity = isLocal && !profile.city.trim();
            return Section(
              {
                title: `${goal} · ${matches.length}`,
                action: html`<button type="button" ${onClick('goals.remove', goal)} class="text-2xs text-muted underline">
                  Remove
                </button>`,
              },
              matches.length === 0
                ? Card(
                    {},
                    html`<p class="text-xs leading-relaxed text-muted">
                      ${needsCity
                        ? 'Set your city in Settings → Your profile to see who is near you.'
                        : isLocal
                          ? `Nobody you know lives in ${profile.city.trim()} yet — every coffee nearby counts.`
                          : /mentor/i.test(goal)
                            ? 'Nobody is marked as a mentor yet. Set “Link type → Mentor” on a profile, or this is the gap to work on.'
                            : 'Nobody in your network matches yet — a gap worth filling. Tags, jobs and notes are what this searches.'}
                    </p>`,
                  )
                : html`<div class="space-y-1.5">
                    ${matches.slice(0, 6).map(({ contact, why }) =>
                      Card(
                        { click: onClick('goals.open', contact.id) },
                        html`<div class="flex items-center gap-3">
                          ${Avatar(contact, 'sm')}
                          <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5">
                              ${StatusDot(contactStatus(contact, lastMap.get(contact.id)?.date ?? null))}
                              <span class="truncate text-sm">${contactDisplayName(contact)}</span>
                            </div>
                            <div class="truncate text-2xs text-muted">${why}</div>
                          </div>
                        </div>`,
                      ),
                    )}
                    ${matches.length > 6 ? html`<p class="px-0.5 text-2xs text-muted">and ${matches.length - 6} more</p>` : ''}
                  </div>`,
            );
          })}
        </div>`}
  </div>`;
}
