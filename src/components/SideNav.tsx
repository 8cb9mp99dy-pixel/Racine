import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import type { Tab } from './BottomTabBar';
import { SyncBadge } from '../features/review/SyncBadge';

const ITEMS: { id: Tab; label: string; icon: IconName; hint: string }[] = [
  { id: 'map', label: 'Globe', icon: 'globe', hint: 'Everyone, by place' },
  { id: 'today', label: 'Today', icon: 'sun', hint: 'What needs you' },
  { id: 'people', label: 'People', icon: 'people', hint: 'The full list' },
  { id: 'network', label: 'Network', icon: 'compass', hint: 'Pipeline and graph' },
  { id: 'review', label: 'Review', icon: 'chart', hint: 'Stats and settings' },
];

/** Desktop navigation. Hidden below lg, where the bottom tab bar takes over. */
export function SideNav(props: {
  tab: Tab;
  onChange: (tab: Tab) => void;
  onAdd: () => void;
  onSearch: () => void;
  count: number;
}) {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
      <div className="flex flex-col items-center px-2 text-center">
        <Logo size={72} />
        <div className="mt-2 text-base font-semibold tracking-tight">Racine</div>
        <div className="mt-0.5 text-2xs text-muted">
          {props.count} {props.count === 1 ? 'person' : 'people'}
        </div>
      </div>

      <button
        type="button"
        onClick={props.onSearch}
        className="mt-5 flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-xs text-muted transition-colors hover:bg-soft"
      >
        <Icon name="search" size={14} />
        <span className="flex-1">Search</span>
        <kbd className="rounded border border-line px-1 text-2xs">⌘K</kbd>
      </button>

      <nav className="mt-4 flex flex-col gap-0.5">
        {ITEMS.map((item) => {
          const active = props.tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => props.onChange(item.id)}
              className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                active ? 'bg-soft text-ink' : 'text-muted hover:bg-soft/70'
              }`}
            >
              <Icon name={item.icon} size={18} strokeWidth={active ? 1.9 : 1.5} />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${active ? 'font-medium' : ''}`}>{item.label}</span>
                <span className="block truncate text-2xs text-muted">{item.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={props.onAdd}
        className="mt-6 flex items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2.5 text-sm font-medium text-page"
      >
        <Icon name="plus" size={16} strokeWidth={1.9} />
        Add person
      </button>

      <div className="mt-auto px-1 pt-6">
        <SyncBadge />
      </div>
    </aside>
  );
}
