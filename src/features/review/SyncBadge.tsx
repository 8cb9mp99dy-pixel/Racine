import { useSyncStatus } from '../../lib/hooks';

export function SyncBadge() {
  const { configured, pending, online } = useSyncStatus();
  if (!configured) {
    return (
      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        Local only
      </span>
    );
  }
  if (!online) {
    return (
      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
        Offline{pending > 0 ? ` · ${pending} queued` : ''}
      </span>
    );
  }
  if (pending > 0) {
    return (
      <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
        Syncing · {pending}
      </span>
    );
  }
  return (
    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
      Synced ✓
    </span>
  );
}
