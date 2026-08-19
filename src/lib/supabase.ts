import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Supabase is configured at runtime (Settings → Sync), not at build time:
// the app is fully usable local-only, and every offline write stays queued
// in the outbox until sync is configured and signed in.

const CONFIG_KEY = 'racine_sync_config';

export type SyncConfig = { url: string; anonKey: string };

let client: SupabaseClient | null = null;
let clientConfig: string | null = null;

export function getSyncConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SyncConfig;
    if (!parsed.url || !parsed.anonKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSyncConfig(config: SyncConfig | null): void {
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  else localStorage.removeItem(CONFIG_KEY);
  client = null;
  clientConfig = null;
}

export function getSupabase(): SupabaseClient | null {
  const config = getSyncConfig();
  if (!config) return null;
  const key = `${config.url}|${config.anonKey}`;
  if (!client || clientConfig !== key) {
    client = createClient(config.url, config.anonKey);
    clientConfig = key;
  }
  return client;
}

export async function isSignedIn(): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return data.session != null;
}
