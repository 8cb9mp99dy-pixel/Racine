import { Icon, type IconName } from './Icon';

export type Tab = 'today' | 'people' | 'map' | 'network' | 'review';

// Globe first: the map is the home screen. Line icons only — no emoji.
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'map', label: 'Globe', icon: 'globe' },
  { id: 'today', label: 'Today', icon: 'sun' },
  { id: 'people', label: 'People', icon: 'people' },
  { id: 'network', label: 'Network', icon: 'compass' },
  { id: 'review', label: 'Review', icon: 'chart' },
];

export function BottomTabBar(props: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-lg">
        {TABS.map((t) => {
          const active = props.tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onChange(t.id)}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] tracking-wide transition-colors ${
                active ? 'text-ink' : 'text-muted'
              }`}
            >
              <Icon name={t.icon} size={21} strokeWidth={active ? 1.9 : 1.4} />
              <span className={active ? 'font-semibold' : 'font-medium'}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
