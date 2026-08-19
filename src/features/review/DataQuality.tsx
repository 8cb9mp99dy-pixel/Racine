import { useMemo, useState } from 'react';
import { useContacts } from '../../lib/hooks';
import { Avatar, Card, Section, contactDisplayName } from '../../components/ui';
import {
  completeness,
  findDuplicates,
  missingFieldLabel,
  missingFields,
  type MissingField,
} from '../../lib/logic/quality';
import { softDelete } from '../../lib/api';
import { useNav } from '../../lib/nav';

const FIELDS: MissingField[] = [
  'reach',
  'city',
  'birthday',
  'occupation',
  'how_we_met',
  'interests',
];

/** Housekeeping: what is missing, and who looks entered twice. */
export function DataQuality() {
  const contacts = useContacts();
  const { openContact } = useNav();
  const [field, setField] = useState<MissingField | null>(null);

  const gaps = useMemo(() => {
    const map = new Map<MissingField, string[]>();
    for (const c of contacts) {
      for (const f of missingFields(c)) {
        map.set(f, [...(map.get(f) ?? []), c.id]);
      }
    }
    return map;
  }, [contacts]);

  const duplicates = useMemo(() => findDuplicates(contacts), [contacts]);
  const average = contacts.length
    ? contacts.reduce((sum, c) => sum + completeness(c), 0) / contacts.length
    : 0;
  const shown = field ? contacts.filter((c) => missingFields(c).includes(field)) : [];

  if (contacts.length === 0) return null;

  return (
    <>
      <Section title="Profile completeness">
        <Card>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {Math.round(average * 100)}%
            </span>
            <span className="text-2xs text-muted">of profile fields filled in, on average</span>
          </div>
          <div className="mt-3 space-y-2">
            {FIELDS.filter((f) => (gaps.get(f)?.length ?? 0) > 0).map((f) => {
              const count = gaps.get(f)!.length;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setField(field === f ? null : f)}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <span className="w-32 shrink-0 text-xs">{missingFieldLabel(f)}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
                    <span
                      className="block h-full rounded-full bg-ink"
                      style={{ width: `${(count / contacts.length) * 100}%` }}
                    />
                  </span>
                  <span className="w-6 text-right text-2xs tabular-nums text-muted">{count}</span>
                </button>
              );
            })}
          </div>
          {shown.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
              {shown.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openContact(c.id)}
                  className="rounded-full border border-line px-2.5 py-1 text-2xs"
                >
                  {contactDisplayName(c)}
                </button>
              ))}
            </div>
          )}
        </Card>
      </Section>

      {duplicates.length > 0 && (
        <Section title={`Possible duplicates · ${duplicates.length}`}>
          <div className="space-y-1.5">
            {duplicates.map((pair, i) => (
              <Card key={i}>
                <div className="mb-2 text-2xs text-muted">{pair.reason}</div>
                {[pair.a, pair.b].map((c) => (
                  <div key={c.id} className="flex items-center gap-3 py-1">
                    <Avatar contact={c} size="sm" />
                    <button
                      type="button"
                      onClick={() => openContact(c.id)}
                      className="min-w-0 flex-1 truncate text-left text-sm"
                    >
                      {contactDisplayName(c)}
                      <span className="ml-2 text-2xs text-muted">
                        {[c.job, c.city].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete ${contactDisplayName(c)}? Merge anything you want to keep first.`,
                          )
                        ) {
                          void softDelete('contact', c.id);
                        }
                      }}
                      className="text-2xs text-muted"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </Card>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
