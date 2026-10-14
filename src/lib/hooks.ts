import { useLiveQuery } from 'dexie-react-hooks';
import { db, withContactDefaults, type ContactRow, type InteractionRow } from './db';
import { getProfile, getStrictLocal, type MyProfile } from './settings';
import { DEFAULT_TEMPLATES, type Template } from './logic/templates';
import { getSupabase, getSyncConfig } from './supabase';
import { useEffect, useState } from 'react';

export function useContacts(): ContactRow[] {
  return (
    useLiveQuery(async () => {
      const rows = await db.contact.toArray();
      return rows
        .filter((c) => !c.deleted)
        .map(withContactDefaults)
        .sort((a, b) => a.first_name.localeCompare(b.first_name));
    }, []) ?? []
  );
}

export function useContact(id: string | undefined): ContactRow | undefined {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const row = await db.contact.get(id);
    return row ? withContactDefaults(row) : undefined;
  }, [id]);
}

export function useAllInteractions(): InteractionRow[] {
  return (
    useLiveQuery(async () => {
      const rows = await db.interaction.toArray();
      return rows.filter((i) => !i.deleted).sort((a, b) => b.date.localeCompare(a.date));
    }, []) ?? []
  );
}

export function useInteractionsFor(contactId: string): InteractionRow[] {
  return (
    useLiveQuery(async () => {
      const rows = await db.interaction.where('contact_id').equals(contactId).toArray();
      return rows.filter((i) => !i.deleted).sort((a, b) => b.date.localeCompare(a.date));
    }, [contactId]) ?? []
  );
}

export function useReminders() {
  return (
    useLiveQuery(async () => {
      const rows = await db.reminder.toArray();
      return rows.filter((r) => !r.deleted).sort((a, b) => a.due_date.localeCompare(b.due_date));
    }, []) ?? []
  );
}

export function useConnections() {
  return (
    useLiveQuery(async () => (await db.connection.toArray()).filter((c) => !c.deleted), []) ?? []
  );
}

export function useOpportunities() {
  return (
    useLiveQuery(async () => (await db.opportunity.toArray()).filter((o) => !o.deleted), []) ?? []
  );
}

export function useValueLogs() {
  return (
    useLiveQuery(async () => (await db.value_log.toArray()).filter((v) => !v.deleted), []) ?? []
  );
}

/** contactId -> most recent non-planned interaction (or undefined). */
export function useLastInteractionMap(): Map<string, InteractionRow> {
  const interactions = useAllInteractions();
  const map = new Map<string, InteractionRow>();
  const now = new Date().toISOString();
  for (const i of interactions) {
    if (i.planned || i.date > now) continue;
    if (!map.has(i.contact_id)) map.set(i.contact_id, i); // list is date-desc
  }
  return map;
}

export function useProfile(): MyProfile {
  return (
    useLiveQuery(async () => getProfile(), []) ?? { name: '', city: '', interests: [], goals: [] }
  );
}

export function useStrictLocal(): boolean {
  return useLiveQuery(async () => getStrictLocal(), []) ?? false;
}

export type SyncStatus = {
  configured: boolean;
  /** Configured but no session yet: nothing can sync until sign-in. */
  signedIn: boolean;
  pending: number;
  online: boolean;
};

export function useSyncStatus(): SyncStatus {
  const pending = useLiveQuery(async () => db.outbox.count(), []) ?? 0;
  const [online, setOnline] = useState(navigator.onLine);
  const [signedIn, setSignedIn] = useState(false);
  const configured = getSyncConfig() != null;

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setSignedIn(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => setSignedIn(data.session != null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setSignedIn(session != null),
    );
    return () => data.subscription.unsubscribe();
  }, [configured]);

  return { configured, signedIn, pending, online };
}

/** Message templates, as edited in Review → Templates (defaults until then). */
export function useTemplates(): Template[] {
  return (
    useLiveQuery(async () => {
      const row = await db.meta.get('templates');
      if (!row) return DEFAULT_TEMPLATES;
      try {
        return JSON.parse(row.value) as Template[];
      } catch {
        return DEFAULT_TEMPLATES;
      }
    }, []) ?? DEFAULT_TEMPLATES
  );
}
