import { useEffect, useState } from 'react';
import { db } from '../../lib/db';
import { Card, PrimaryButton, Section, inputCls } from '../../components/ui';
import { DEFAULT_TEMPLATES, type Template } from '../../lib/logic/templates';

export const TEMPLATES_KEY = 'templates';
const KEY = TEMPLATES_KEY;

export function Templates() {
  const [templates, setTemplates] = useState<Template[]>(DEFAULT_TEMPLATES);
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
        Placeholders: {'{name}'}, {'{place}'}, {'{topic}'}, {'{company}'}, {'{city}'}. On
        someone's profile, Ideas shows each template already filled in for them.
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
