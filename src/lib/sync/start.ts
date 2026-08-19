import { startFlushTriggers } from './flush';
import { startRealtimeSync } from './realtime';
import { pullAll } from './pull';
import { getSyncConfig } from '../supabase';

let stop: (() => void) | null = null;

// Idempotent: (re)starts the sync machinery. Called on app start and again
// after the user configures/changes sync settings.
export function startSync(): void {
  stop?.();
  stop = null;
  if (!getSyncConfig()) return;

  const safePull = () => void pullAll().catch(() => {});
  safePull();
  const stopFlush = startFlushTriggers();
  const stopRealtime = startRealtimeSync();

  const pullTrigger = safePull;
  window.addEventListener('focus', pullTrigger);
  window.addEventListener('online', pullTrigger);
  const interval = setInterval(pullTrigger, 60_000);

  stop = () => {
    stopFlush();
    stopRealtime();
    window.removeEventListener('focus', pullTrigger);
    window.removeEventListener('online', pullTrigger);
    clearInterval(interval);
  };
}
