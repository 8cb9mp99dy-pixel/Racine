import type { ContactRow, InteractionRow } from '../db';

export type Template = { id: string; name: string; body: string };

export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: 'thanks',
    name: 'Thanks after meeting',
    body: "Hi {name}, really enjoyed our chat at {place}. {topic} stuck with me — let's keep in touch!",
  },
  {
    id: 'advice',
    name: 'Asking for advice',
    body: "Hi {name}, I'm looking into {topic} and your take would mean a lot. Would you have 20 minutes in the coming weeks?",
  },
  {
    id: 'reconnect',
    name: 'Reconnecting',
    body: "Hey {name}! It's been way too long. I was thinking about {topic} the other day and thought of you — how have you been?",
  },
  {
    id: 'event',
    name: 'Post-event follow-up',
    body: "Hi {name}, great meeting you at {place}. As promised, here's {topic}. Let me know what you think!",
  },
  {
    id: 'collab',
    name: 'Proposing a collaboration',
    body: "Hi {name}, I've been working on {topic} and I think there could be something interesting to build together. Coffee sometime?",
  },
  {
    id: 'intro',
    name: 'Asking for a warm intro',
    body: "Hey {name}, I saw you know {topic}. Would you feel comfortable introducing us? Happy to send a short blurb you can forward.",
  },
];

export const PLACEHOLDERS = ['{name}', '{place}', '{topic}', '{company}', '{city}'] as const;

/**
 * Fill a template for one person. Placeholders the file knows nothing about
 * stay visible in brackets, so a copied message never silently says
 * "at ." — you see exactly what still needs a word from you.
 */
export function fillTemplate(
  body: string,
  contact: ContactRow,
  lastInteraction: InteractionRow | null,
): { text: string; missing: string[] } {
  const values: Record<string, string | null> = {
    name: contact.nickname || contact.first_name || null,
    place: contact.met_place || contact.met_context || contact.city || null,
    topic: lastInteraction?.summary || contact.last_topic || contact.interests[0] || null,
    company: contact.company,
    city: contact.city,
  };
  const missing: string[] = [];
  const text = body.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!(key in values)) return match;
    const value = values[key]?.trim();
    if (value) return value;
    missing.push(key);
    return `[${key}]`;
  });
  return { text, missing };
}
