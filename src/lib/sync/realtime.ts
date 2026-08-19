import { getSupabase } from '../supabase';
import { pullAll } from './pull';
import { SYNCED_TABLES } from './types';

// A convenience nudge on top of the outbox/pull design, not a replacement
// for it: any change on a synced table triggers an extra pull so other
// devices update closer to instantly, with the focus/interval/online
// polling remaining as the fallback if a Realtime event is ever missed.
export function startRealtimeSync(): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  let channel = supabase.channel('racine-sync');
  for (const table of SYNCED_TABLES) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => void pullAll().catch(() => {}),
    );
  }
  channel.subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
