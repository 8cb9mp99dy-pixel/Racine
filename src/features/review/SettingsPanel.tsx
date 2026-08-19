import { useEffect, useRef, useState } from 'react';
import { Card, GhostButton, PrimaryButton, Section, inputCls } from '../../components/ui';
import { TagInput } from '../../components/TagInput';
import { getProfile, setProfile, getStrictLocal, setStrictLocal, type MyProfile } from '../../lib/settings';
import { getSupabase, getSyncConfig, setSyncConfig } from '../../lib/supabase';
import { startSync } from '../../lib/sync/start';
import { exportBackup, exportContactsCsv, downloadBackup, importBackup } from '../../lib/backup';
import { useSyncStatus } from '../../lib/hooks';
import { db } from '../../lib/db';
import { seedDemoData } from '../../lib/demo';

export function SettingsPanel() {
  const [profile, setProfileState] = useState<MyProfile>({ name: '', city: '', interests: [] });
  const [strict, setStrict] = useState(false);
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const sync = useSyncStatus();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getProfile().then(setProfileState);
    void getStrictLocal().then(setStrict);
    const config = getSyncConfig();
    if (config) {
      setUrl(config.url);
      setAnonKey(config.anonKey);
    }
    void getSupabase()
      ?.auth.getSession()
      .then(({ data }) => setSignedIn(data.session != null));
  }, []);

  const saveProfile = async (next: MyProfile) => {
    setProfileState(next);
    await setProfile(next);
  };

  const connect = async () => {
    setSyncConfig({ url: url.trim(), anonKey: anonKey.trim() });
    startSync();
    setStatus('Sync configured. Now sign in with your email below.');
  };

  const sendMagicLink = async () => {
    const supabase = getSupabase();
    if (!supabase) return setStatus('Configure the URL and key first.');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.href },
    });
    setStatus(error ? `Error: ${error.message}` : 'Magic link sent — check your inbox.');
  };

  return (
    <div>
      <Section title="Your profile (used for common ground)">
        <Card>
          <input
            className={`${inputCls} mb-2`}
            placeholder="Your name"
            value={profile.name}
            onChange={(e) => void saveProfile({ ...profile, name: e.target.value })}
          />
          <input
            className={`${inputCls} mb-2`}
            placeholder="Your city"
            value={profile.city}
            onChange={(e) => void saveProfile({ ...profile, city: e.target.value })}
          />
          <div className="text-xs text-gray-500">Your interests</div>
          <TagInput
            value={profile.interests}
            onChange={(v) => void saveProfile({ ...profile, interests: v })}
          />
        </Card>
      </Section>

      <Section title="Privacy">
        <Card>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={strict}
              onChange={async (e) => {
                setStrict(e.target.checked);
                await setStrictLocal(e.target.checked);
                if (e.target.checked) setSyncConfig(null);
              }}
              className="mt-0.5 h-4 w-4 accent-indigo-600"
            />
            <span>
              <b>Strict private mode</b>
              <span className="block text-xs text-gray-500">
                Everything stays on this device. Cloud sync is disabled and any existing
                configuration is cleared.
              </span>
            </span>
          </label>
        </Card>
      </Section>

      {!strict && (
        <Section title="Cloud sync (optional)">
          <Card>
            <p className="mb-2 text-xs text-gray-500">
              Racine works fully offline. Add a Supabase project to reach your data from your phone
              and laptop. Everything you create before connecting syncs up as soon as you sign in.
            </p>
            <input
              className={`${inputCls} mb-2`}
              placeholder="Supabase project URL (https://xxxx.supabase.co)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <input
              className={`${inputCls} mb-2`}
              placeholder="Anon public key"
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
            />
            <div className="flex gap-2">
              <PrimaryButton onClick={() => void connect()} disabled={!url.trim() || !anonKey.trim()}>
                Save config
              </PrimaryButton>
              {getSyncConfig() && (
                <GhostButton
                  onClick={() => {
                    setSyncConfig(null);
                    setUrl('');
                    setAnonKey('');
                    setStatus('Sync disconnected — data stays local.');
                  }}
                >
                  Disconnect
                </GhostButton>
              )}
            </div>

            {getSyncConfig() && (
              <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-800">
                <input
                  className={`${inputCls} mb-2`}
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <div className="flex gap-2">
                  <PrimaryButton onClick={() => void sendMagicLink()} disabled={!email.trim()}>
                    Send magic link
                  </PrimaryButton>
                  {signedIn && (
                    <GhostButton
                      onClick={async () => {
                        await getSupabase()?.auth.signOut();
                        setSignedIn(false);
                        setStatus('Signed out.');
                      }}
                    >
                      Sign out
                    </GhostButton>
                  )}
                </div>
              </div>
            )}

            <div className="mt-2 text-xs text-gray-500">
              Status: {sync.configured ? (signedIn ? 'connected' : 'configured, not signed in') : 'local only'}
              {sync.pending > 0 && ` · ${sync.pending} change(s) queued`}
            </div>
            {status && <div className="mt-1 text-xs text-accent-600 dark:text-accent-400">{status}</div>}
          </Card>
        </Section>
      )}

      <Section title="Your data">
        <Card>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={async () => downloadBackup(await exportBackup())}>
              Export backup (JSON)
            </PrimaryButton>
            <GhostButton
              onClick={async () => {
                const csv = await exportContactsCsv();
                const blob = new Blob([csv], { type: 'text/csv' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'racine-contacts.csv';
                a.click();
              }}
            >
              Export CSV
            </GhostButton>
            <GhostButton onClick={() => fileRef.current?.click()}>Import backup</GhostButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const { imported } = await importBackup(await file.text());
                  setStatus(`Imported ${imported} rows.`);
                } catch (err) {
                  setStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
                }
              }}
            />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Exports are yours to keep — structured JSON you can read, move, or feed into anything else.
          </p>
        </Card>
      </Section>

      <Section title="Try it out">
        <Card>
          <div className="flex flex-wrap gap-2">
            <GhostButton
              onClick={async () => {
                const count = await seedDemoData();
                setStatus(count > 0 ? `Added ${count} sample people.` : 'Sample data already present.');
              }}
            >
              Load sample data
            </GhostButton>
            <GhostButton
              onClick={async () => {
                if (!window.confirm('Erase ALL local data on this device?')) return;
                await Promise.all([
                  db.contact.clear(), db.interaction.clear(), db.reminder.clear(),
                  db.opportunity.clear(), db.connection.clear(), db.value_log.clear(),
                  db.outbox.clear(),
                ]);
                setStatus('Local data erased.');
              }}
            >
              Erase local data
            </GhostButton>
          </div>
        </Card>
      </Section>
    </div>
  );
}
