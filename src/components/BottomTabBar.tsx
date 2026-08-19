export type Tab = 'today' | 'people' | 'map' | 'network' | 'review';

// Globe first: the map is the home screen.
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'map', label: 'Globe', icon: '🌍' },
  { id: 'today', label: 'Today', icon: '☀️' },
  { id: 'people', label: 'People', icon: '👥' },
  { id: 'network', label: 'Network', icon: '🧭' },
  { id: 'review', label: 'Review', icon: '📊' },
];

export function BottomTabBar(props: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-lg">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => props.onChange(t.id)}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${
              props.tab === t.id
                ? 'text-accent-600 dark:text-accent-400'
                : 'text-gray-500 dark:text-gray-400'
            }`}
          >
            <span className="text-lg leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
