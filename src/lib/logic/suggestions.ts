import type { ContactRow, InteractionRow } from '../db';
import { timeAgo } from '../dates';

export type Suggestion = { reason: string; message: string };

function firstName(c: ContactRow): string {
  return c.nickname || c.first_name;
}

/**
 * Natural follow-up openers grounded in something remembered, so a nudge
 * never reads as automated.
 */
export function followUpSuggestions(
  contact: ContactRow,
  lastInteraction: InteractionRow | null,
): Suggestion[] {
  const name = firstName(contact);
  const out: Suggestion[] = [];

  const topic = lastInteraction?.summary || contact.last_topic;
  if (topic && lastInteraction) {
    out.push({
      reason: `Last time (${timeAgo(lastInteraction.date)}) you talked about: ${topic}`,
      message: `Hey ${name}! I was just thinking about what you told me about ${topic.toLowerCase()} — how did it go?`,
    });
  } else if (topic) {
    out.push({
      reason: `Last memorable topic: ${topic}`,
      message: `Hey ${name}! How did things turn out with ${topic.toLowerCase()}?`,
    });
  }

  if (contact.interests.length > 0) {
    const interest = contact.interests[0];
    out.push({
      reason: `Shared interest: ${interest}`,
      message: `Hey ${name}, I came across something about ${interest.toLowerCase()} and thought of you. How have you been?`,
    });
  }

  if (contact.job || contact.company) {
    const work = [contact.job, contact.company].filter(Boolean).join(' at ');
    out.push({
      reason: `Career check-in (${work})`,
      message: `Hi ${name}! How are things going at ${contact.company ?? 'work'}? Would love to catch up soon.`,
    });
  }

  if (out.length === 0) {
    out.push({
      reason: 'Simple check-in',
      message: `Hey ${name}! It's been a while — how have you been? Would be great to catch up.`,
    });
  }
  return out;
}

/** Legitimate pretexts to get back in touch. */
export function reconnectPretexts(contact: ContactRow): string[] {
  const out: string[] = [];
  if (contact.job) out.push(`Share an article related to ${contact.job.toLowerCase()}`);
  if (contact.city) out.push(`Mention an event or exhibition happening in ${contact.city}`);
  if (contact.met_place || contact.met_context) {
    out.push(`Bring up a shared memory from ${contact.met_place ?? contact.met_context}`);
  }
  if (contact.interests.length > 0) {
    out.push(`Send a recommendation about ${contact.interests[0].toLowerCase()}`);
  }
  out.push('Congratulate them on something recent (check their profiles)');
  return out;
}

const ACTIVITY_BY_INTEREST: [RegExp, string][] = [
  [/sport|gym|run|fitness|foot|tennis|basket|climb/i, 'Do a sports session together'],
  [/music|concert|guitar|piano|dj/i, 'Find a concert or gig to attend together'],
  [/food|cooking|restaurant|cuisine|wine|beer|coffee/i, 'Try a new restaurant or café'],
  [/art|museum|photo|cinema|film|movie|theatre/i, 'Visit an exhibition or catch a film'],
  [/travel|hik|nature|ski|surf/i, 'Plan a day trip or outdoor outing'],
  [/game|gaming|chess|board/i, 'Organise a games night'],
  [/tech|startup|crypto|ai|design/i, 'Go to a meetup or talk together'],
];

/** Activity ideas for seeing someone again, from their interests. */
export function activityIdeas(contact: ContactRow): string[] {
  const ideas = new Set<string>();
  for (const interest of contact.interests) {
    for (const [pattern, idea] of ACTIVITY_BY_INTEREST) {
      if (pattern.test(interest)) ideas.add(idea);
    }
  }
  if (ideas.size === 0) ideas.add('Grab a coffee or lunch');
  return [...ideas];
}
