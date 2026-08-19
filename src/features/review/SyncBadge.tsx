import { useSyncStatus } from '../../lib/hooks';

export function SyncBadge() {
  const { configured, pending, online } = useSyncStatus();

  const label = !configured
    ? 'Local'
    : !online
      ? pending > 0
        ? `Offline · ${pending}`
        : 'Offline'
      : pending > 0
        ? `Syncing · ${pending}`
        : 'Synced';

  return (
    <span className="rounded-full border border-line px-2.5 py-1 text-2xs text-muted">{label}</span>
  );
}
