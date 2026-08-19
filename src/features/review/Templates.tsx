import { useEffect, useState } from 'react';
import { db } from '../../lib/db';
import { Card, PrimaryButton, Section, inputCls } from '../../components/ui';

export type Template = { id: string; name: string; body: string };

const DEFAULTS: Template[] = [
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

const KEY = 'templates';

export function Templates() {
  const [templates, setTemplates] = useState<Template[]>(DEFAULTS);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    void db.meta.get(KEY).then((row) => {
      if (row) {
        try {
          setTemplates(JSON.parse(row.value) as Template[]);
        } catch {
          /* fall back to defaults */
        }
      }
    });
  }, []);

  const persist = async (next: Template[]) => {
    setTemplates(next);
    await db.meta.put({ key: KEY, value: JSON.stringify(next) });
  };

  return (
    <Section title="Message templates">
      <p className="mb-2.5 px-0.5 text-2xs leading-relaxed text-muted">
        Placeholders: {'{name}'}, {'{place}'}, {'{topic}'}. Edit freely — they are saved on this
        device.
      </p>
      <div className="space-y-2">
        {templates.map((t, i) => (
          <Card key={t.id}>
            <input
              className={`${inputCls} mb-2`}
              value={t.name}
              onChange={(e) => {
                const next = [...templates];
                next[i] = { ...t, name: e.target.value };
                void persist(next);
              }}
            />
            <textarea
              className={`${inputCls} min-h-20`}
              value={t.body}
              onChange={(e) => {
                const next = [...templates];
                next[i] = { ...t, body: e.target.value };
                void persist(next);
              }}
            />
            <div className="mt-2 flex gap-3">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(t.body);
                  setCopied(t.id);
                  setTimeout(() => setCopied(null), 1500);
                }}
                className="text-2xs text-muted underline">
                {copied === t.id ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => void persist(templates.filter((x) => x.id !== t.id))}
                className="text-2xs text-muted"
              >
                Delete
              </button>
            </div>
          </Card>
        ))}
      </div>
      <PrimaryButton
        className="mt-3 w-full"
        onClick={() =>
          void persist([
            ...templates,
            { id: crypto.randomUUID(), name: 'New template', body: 'Hi {name}, …' },
          ])
        }
      >
        + Add template
      </PrimaryButton>
    </Section>
  );
}
