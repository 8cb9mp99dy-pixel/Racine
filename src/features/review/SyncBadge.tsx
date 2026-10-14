import { useSyncStatus } from '../../lib/hooks';

export function SyncBadge() {
  const { configured, signedIn, pending, online } = useSyncStatus();

  // "Synced" used to show as soon as a URL was saved, before any sign-in —
  // while nothing was actually leaving the device.
  const label = !configured
    ? 'Local'
    : !signedIn
      ? 'Sign in to sync'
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
