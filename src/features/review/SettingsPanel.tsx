import { useEffect, useRef, useState } from 'react';
import { Card, Field, GhostButton, PrimaryButton, Section, inputCls } from '../../components/ui';
import { TagInput } from '../../components/TagInput';
import { getProfile, setProfile, getStrictLocal, setStrictLocal, type MyProfile } from '../../lib/settings';
import { getSupabase, getSyncConfig, setSyncConfig } from '../../lib/supabase';
import { startSync } from '../../lib/sync/start';
import {
  downloadBackup,
  eraseLocalData,
  exportBackup,
  exportContactsCsv,
  importBackup,
} from '../../lib/backup';
import { buildFullWorkbook, downloadBlob } from '../../lib/export/workbook';
import { importVcards } from '../../lib/vcard';
import { importLinkedIn } from '../../lib/linkedin';
import { todayYmd } from '../../lib/dates';
import { useSyncStatus } from '../../lib/hooks';
import { seedDemoData } from '../../lib/demo';
import {
  DEFAULT_NOTIFY,
  checkAndNotify,
  getNotifySettings,
  notificationPermission,
  requestNotificationPermission,
  setNotifySettings,
  type NotifySettings,
} from '../../lib/notify';

export function SettingsPanel() {
  const [profile, setProfileState] = useState<MyProfile>({ name: '', city: '', interests: [], goals: [] });
  const [strict, setStrict] = useState(false);
  const [notify, setNotify] = useState<NotifySettings>(DEFAULT_NOTIFY);
  const [permission, setPermission] = useState(notificationPermission());
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [excludePrivate, setExcludePrivate] = useState(false);
  const sync = useSyncStatus();
  const backupRef = useRef<HTMLInputElement>(null);
  const vcardRef = useRef<HTMLInputElement>(null);
  const linkedinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getProfile().then(setProfileState);
    void getStrictLocal().then(setStrict);
    void getNotifySettings().then(setNotify);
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

  const saveNotify = async (next: NotifySettings) => {
    setNotify(next);
    await setNotifySettings(next);
  };

  const enableNotifications = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      await saveNotify({ ...notify, enabled: true });
      setStatus('Reminders on. Racine will nudge you at most once a day.');
    } else if (result === 'unsupported') {
      setStatus('This browser cannot show notifications. Install the app to your home screen first.');
    } else {
      setStatus('Permission denied — you can re-enable it in your browser settings.');
    }
  };

  const connect = () => {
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
      <Section title="Your profile">
        <Card className="space-y-3">
          <input
            className={inputCls}
            placeholder="Your name"
            value={profile.name}
            onChange={(e) => void saveProfile({ ...profile, name: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="Your city"
            value={profile.city}
            onChange={(e) => void saveProfile({ ...profile, city: e.target.value })}
          />
          <Field label="Your interests" hint="Used to surface what you have in common with people.">
            <TagInput
              value={profile.interests}
              onChange={(v) => void saveProfile({ ...profile, interests: v })}
            />
          </Field>
        </Card>
      </Section>

      <Section title="Reminders">
        <Card className="space-y-3">
          <p className="text-xs leading-relaxed text-muted">
            Get a notification when people slip past their rhythm. Each person's own cadence still
            applies — this is the extra grace on top of it before Racine says anything.
          </p>
          <div className="flex items-center gap-2">
            {permission === 'granted' && notify.enabled ? (
              <GhostButton onClick={() => void saveNotify({ ...notify, enabled: false })}>
                Turn off
              </GhostButton>
            ) : (
              <PrimaryButton onClick={() => void enableNotifications()}>
                Enable reminders
              </PrimaryButton>
            )}
            {permission === 'granted' && notify.enabled && (
              <GhostButton
                onClick={async () => {
                  const fired = await checkAndNotify();
                  setStatus(
                    fired
                      ? 'Sent a reminder.'
                      : 'Nothing overdue right now (or already reminded today).',
                  );
                }}
              >
                Test now
              </GhostButton>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Grace period (days)">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={notify.graceDays}
                onChange={(e) =>
                  void saveNotify({ ...notify, graceDays: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </Field>
            <Field label="At most once every (days)">
              <input
                type="number"
                min={1}
                className={inputCls}
                value={notify.quietDays}
                onChange={(e) =>
                  void saveNotify({ ...notify, quietDays: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </Field>
          </div>
          <p className="text-2xs text-muted">
            Status:{' '}
            {permission === 'unsupported'
              ? 'not supported in this browser'
              : permission !== 'granted'
                ? 'permission not granted'
                : notify.enabled
                  ? 'on'
                  : 'off'}
          </p>
        </Card>
      </Section>

      <Section title="Privacy">
        <Card>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={strict}
              onChange={async (e) => {
                setStrict(e.target.checked);
                await setStrictLocal(e.target.checked);
                if (e.target.checked) {
                  setSyncConfig(null);
                  // Stop the running pull/flush timers and the realtime channel
                  // now, not at the next reload.
                  startSync();
                }
              }}
              className="mt-0.5 h-4 w-4 accent-black dark:accent-white"
            />
            <span>
              Strict private mode
              <span className="mt-0.5 block text-2xs leading-relaxed text-muted">
                Everything stays on this device. Cloud sync is disabled and any existing
                configuration is cleared.
              </span>
            </span>
          </label>
        </Card>
      </Section>

      {!strict && (
        <Section title="Cloud sync">
          <Card className="space-y-3">
            <p className="text-xs leading-relaxed text-muted">
              Racine works fully offline. Add a Supabase project to reach your data from your phone
              and laptop — everything created before connecting uploads as soon as you sign in.
            </p>
            <input
              className={inputCls}
              placeholder="Supabase project URL"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Anon public key"
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
            />
            <div className="flex gap-2">
              <PrimaryButton onClick={connect} disabled={!url.trim() || !anonKey.trim()}>
                Save config
              </PrimaryButton>
              {getSyncConfig() && (
                <GhostButton
                  onClick={() => {
                    setSyncConfig(null);
                    startSync();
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
              <div className="space-y-3 border-t border-line pt-3">
                <input
                  className={inputCls}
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

            <p className="text-2xs text-muted">
              Status:{' '}
              {sync.configured
                ? signedIn
                  ? 'connected'
                  : 'configured, not signed in'
                : 'local only'}
              {sync.pending > 0 && ` · ${sync.pending} change(s) queued`}
            </p>
          </Card>
        </Section>
      )}

      <Section title="Export">
        <Card className="space-y-3">
          <PrimaryButton
            className="w-full"
            onClick={async () => {
              setStatus('Building spreadsheet…');
              const blob = await buildFullWorkbook({ excludePrivate });
              downloadBlob(blob, `racine-${todayYmd()}.xlsx`);
              setStatus('Spreadsheet downloaded.');
            }}
          >
            Export everything to Excel
          </PrimaryButton>
          <label className="flex items-start gap-2.5 text-xs">
            <input
              type="checkbox"
              checked={excludePrivate}
              onChange={(e) => setExcludePrivate(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-black dark:accent-white"
            />
            <span>
              Leave out people marked private or sensitive
              <span className="mt-0.5 block text-2xs text-muted">
                For a file you plan to share. Their interactions, reminders and links go too.
              </span>
            </span>
          </label>
          <p className="text-2xs leading-relaxed text-muted">
            One workbook, one sheet per category: people, work and education, places, how you met,
            personal details, interactions, reminders, gifts, value exchanged, opportunities,
            connections and reciprocity — plus a summary.
          </p>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <GhostButton onClick={async () => downloadBackup(await exportBackup())}>
              Backup (JSON)
            </GhostButton>
            <GhostButton
              onClick={async () => {
                const csv = await exportContactsCsv();
                downloadBlob(new Blob([csv], { type: 'text/csv' }), 'racine-contacts.csv');
              }}
            >
              Contacts (CSV)
            </GhostButton>
          </div>
        </Card>
      </Section>

      <Section title="Import">
        <Card className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <GhostButton onClick={() => vcardRef.current?.click()}>Phone contacts (.vcf)</GhostButton>
            <GhostButton onClick={() => linkedinRef.current?.click()}>
              LinkedIn (Connections.csv)
            </GhostButton>
            <GhostButton onClick={() => backupRef.current?.click()}>Restore backup</GhostButton>
          </div>
          <p className="text-2xs leading-relaxed text-muted">
            Importing never overwrites what you have written: people whose name already exists are
            skipped (LinkedIn only adds their profile link), and imported ones are tagged so you can
            find them. LinkedIn: Settings &amp; Privacy → Data privacy → Get a copy of your data →
            Connections.
          </p>
          <input
            ref={linkedinRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const { added, linked, skipped } = await importLinkedIn(await file.text());
              setStatus(
                added + linked + skipped === 0
                  ? 'That file does not look like a LinkedIn Connections export.'
                  : `LinkedIn: added ${added}, linked ${linked} existing profile(s), skipped ${skipped}.`,
              );
              e.target.value = '';
            }}
          />
          <input
            ref={vcardRef}
            type="file"
            accept=".vcf,text/vcard"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const { added, skipped } = await importVcards(await file.text());
              setStatus(`Imported ${added} contact(s), skipped ${skipped} already known.`);
              e.target.value = '';
            }}
          />
          <input
            ref={backupRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const { imported } = await importBackup(await file.text());
                setStatus(`Restored ${imported} rows.`);
              } catch (err) {
                setStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
              }
              e.target.value = '';
            }}
          />
        </Card>
      </Section>

      <Section title="Maintenance">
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
                if (
                  !window.confirm(
                    sync.configured
                      ? "Erase this device's copy? Anything already synced comes back from the cloud on the next sync."
                      : 'Erase all data on this device? This cannot be undone without a backup.',
                  )
                )
                  return;
                await eraseLocalData();
                setStatus('Local data erased.');
              }}
            >
              Erase local data
            </GhostButton>
          </div>
        </Card>
      </Section>

      {status && (
        <p className="px-0.5 pb-4 text-xs text-muted" role="status">
          {status}
        </p>
      )}
    </div>
  );
}
