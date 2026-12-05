#!/usr/bin/env node
// Weekly backup of Racine's cloud copy to a JSON file on this Mac, photos
// included — the same file format as Review → Settings → Backup (JSON), so
// "Restore backup" reads it. Self-contained on purpose: the installer copies
// it to ~/Library/Application Support/Racine/ and launchd runs it there.
//
// The setup code (project URL + anon key + secret) is read from the macOS
// Keychain (service "racine-sync", account "setup-code"); it is never in a
// file. Usage: node weekly-backup.mjs [backup folder]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KEEP = 12; // weeks of backups kept; older files are removed
const folder = process.argv[2] || path.join(os.homedir(), 'Desktop', 'Claude Code', 'racine', 'Backups.nosync');

function setupFromKeychain() {
  // RACINE_SETUP_CODE is only for testing the script by hand.
  let code = process.env.RACINE_SETUP_CODE;
  if (!code) try {
    code = execFileSync('security', ['find-generic-password', '-s', 'racine-sync', '-a', 'setup-code', '-w'], {
      encoding: 'utf8',
    }).trim();
  } catch {
    throw new Error('No Racine setup code in the Keychain. Run tools/backup/install-weekly-backup.sh again.');
  }
  const raw = code.replace(/\s+/g, '');
  const at = raw.indexOf('racine-sync:');
  if (at < 0) throw new Error('The Keychain entry is not a Racine setup code.');
  const o = JSON.parse(Buffer.from(raw.slice(at + 'racine-sync:'.length), 'base64').toString('utf8'));
  return { url: String(o.u).replace(/\/+$/, ''), anonKey: String(o.k), secret: String(o.s) };
}

async function rpc(cfg, fn, body) {
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: cfg.secret, ...body }),
    signal: AbortSignal.timeout(60000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function main() {
  const cfg = setupFromKeychain();
  const row = await rpc(cfg, 'get_racine_data', {});
  if (!row?.data) throw new Error('The cloud holds no Racine data for this setup code yet.');
  const doc = row.data;

  // Put the photos back in, as in a backup made from the app.
  const contacts = Array.isArray(doc.tables?.contact) ? doc.tables.contact : [];
  const wanted = contacts.filter((c) => typeof c.photo === 'string' && c.photo.startsWith('@photo:')).map((c) => c.id);
  const photos = {};
  for (let i = 0; i < wanted.length; i += 20) {
    Object.assign(photos, await rpc(cfg, 'get_racine_photos', { contact_ids: wanted.slice(i, i + 20) }));
  }
  let missing = 0;
  for (const c of contacts) {
    if (typeof c.photo !== 'string' || !c.photo.startsWith('@photo:')) continue;
    const entry = photos[c.id];
    if (entry && `@photo:${entry.hash}` === c.photo) c.photo = entry.photo;
    else {
      c.photo = null;
      missing += 1;
    }
  }

  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const backup = {
    app: 'racine',
    version: 2,
    schemaVersion: doc.schemaVersion ?? 1,
    exported_at: now.toISOString(),
    cloud_updated_at: row.updated_at,
    tables: doc.tables ?? {},
    meta: Object.entries(doc.meta ?? {}).map(([key, value]) => ({ key, value })),
  };

  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `racine-backup-${day}.json`);
  const tmp = `${file}.part`;
  fs.writeFileSync(tmp, JSON.stringify(backup, null, 2));
  fs.renameSync(tmp, file); // never leaves a half-written backup behind

  const old = fs
    .readdirSync(folder)
    .filter((f) => /^racine-backup-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse()
    .slice(KEEP);
  for (const f of old) fs.unlinkSync(path.join(folder, f));

  const people = contacts.filter((c) => !c.deleted).length;
  console.log(
    `${now.toISOString()} saved ${path.basename(file)}: ${people} people` +
      (missing ? `, ${missing} photo(s) not in the cloud yet` : '') +
      (old.length ? `, removed ${old.length} old backup(s)` : ''),
  );
}

main().catch((error) => {
  console.error(`${new Date().toISOString()} backup failed: ${error.message}`);
  process.exit(1);
});
