import { useEffect, useMemo, useRef, useState } from 'react';
import { useAllInteractions, useContacts } from '../lib/hooks';
import { searchContacts } from '../lib/logic/search';
import { useNav } from '../lib/nav';
import type { Tab } from './BottomTabBar';
import { Avatar, contactDisplayName } from './ui';
import { Icon } from './Icon';

type Item =
  | { kind: 'action'; id: string; label: string; hint: string; run: () => void }
  | { kind: 'person'; id: string; label: string; hint: string; run: () => void };

/**
 * ⌘K: jump straight to a person or an action from anywhere. Search is the
 * same weighted search as the People tab, so "fintech Berlin" works here too.
 */
export function CommandPalette(props: {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: Tab) => void;
}) {
  const contacts = useContacts();
  const interactions = useAllInteractions();
  const { push, openContact } = useNav();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!props.open) return;
    setQuery('');
    setActive(0);
    // Focus after the panel is painted.
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [props.open]);

  const byContact = useMemo(() => {
    const map = new Map<string, typeof interactions>();
    for (const i of interactions) {
      const list = map.get(i.contact_id) ?? [];
      list.push(i);
      map.set(i.contact_id, list);
    }
    return map;
  }, [interactions]);

  const items: Item[] = useMemo(() => {
    const close = props.onClose;
    const actions: Item[] = [
      { kind: 'action', id: 'add', label: 'Add a person', hint: 'New', run: () => push({ kind: 'capture' }) },
      { kind: 'action', id: 'globe', label: 'Go to Globe', hint: 'Tab', run: () => props.onNavigate('map') },
      { kind: 'action', id: 'today', label: 'Go to Today', hint: 'Tab', run: () => props.onNavigate('today') },
      { kind: 'action', id: 'people', label: 'Go to People', hint: 'Tab', run: () => props.onNavigate('people') },
      { kind: 'action', id: 'network', label: 'Go to Network', hint: 'Tab', run: () => props.onNavigate('network') },
      { kind: 'action', id: 'review', label: 'Go to Review and settings', hint: 'Tab', run: () => props.onNavigate('review') },
    ].map((a) => ({ ...a, run: () => { close(); a.run(); } })) as Item[];

    const q = query.trim();
    const people = (
      q
        ? searchContacts(contacts, byContact, q)
            .slice(0, 8)
            .map((r) => contacts.find((c) => c.id === r.contactId)!)
            .filter(Boolean)
        : contacts.slice(0, 6)
    ).map<Item>((c) => ({
      kind: 'person',
      id: c.id,
      label: contactDisplayName(c),
      hint: [c.job, c.city].filter(Boolean).join(' · '),
      run: () => {
        close();
        openContact(c.id);
      },
    }));

    const matchingActions = q
      ? actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()))
      : actions;
    return [...people, ...matchingActions];
  }, [query, contacts, byContact, props, push, openContact]);

  useEffect(() => {
    if (active >= items.length) setActive(Math.max(0, items.length - 1));
  }, [items.length, active]);

  if (!props.open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/25 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-page shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Icon name="search" size={17} className="text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                items[active]?.run();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                props.onClose();
              }
            }}
            placeholder="Search people, or type an action…"
            className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-muted"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-2xs text-muted">esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1.5" role="listbox">
          {items.length === 0 && (
            <li className="px-4 py-6 text-center text-xs text-muted">No match.</li>
          )}
          {items.map((item, index) => {
            const contact = item.kind === 'person' ? contacts.find((c) => c.id === item.id) : null;
            return (
              <li key={`${item.kind}-${item.id}`} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={item.run}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left ${
                    index === active ? 'bg-soft' : ''
                  }`}
                >
                  {contact ? (
                    <Avatar contact={contact} size="sm" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted">
                      <Icon name={item.id === 'add' ? 'plus' : 'chevron-right'} size={14} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{item.label}</span>
                    {item.hint && (
                      <span className="block truncate text-2xs text-muted">{item.hint}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
