// Review → Settings → Cloud sync: connect this device to the user's own
// Supabase project, see the sync status, add another device, disconnect.

import { html, on, onClick, onInput, render } from '../ui/core.js';
import { Card, Field, GhostButton, PrimaryButton, inputCls } from '../ui/components.js';
import { MIN_SECRET_LENGTH, encodeSetupCode, parseSetupCode, syncId } from '../lib/sync-logic.js';
import { connect, disconnect, errorMessage, isPending, loadConfig, replaceCloud, syncNow, syncState } from '../sync.js';
import { ConflictChoices, since, syncStatus } from '../ui/sync-badge.js';

const form = {
  code: '',
  url: '',
  anonKey: '',
  secret: '',
  /** 'code' (join with a setup code) or 'manual' (first device). */
  mode: 'code',
  error: null,
  busy: false,
  showCode: false,
  copied: false,
};

function randomSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

on('sync.field', (_e, el, field) => {
  form[field] = el.value;
});
on('sync.mode', (_e, _el, mode) => {
  form.mode = mode;
  form.error = null;
  render();
});
on('sync.generate', () => {
  form.secret = randomSecret();
  render();
});

on('sync.connect', async () => {
  const settings =
    form.mode === 'code'
      ? parseSetupCode(form.code)
      : { url: form.url, anonKey: form.anonKey, secret: form.secret };
  if (!settings) {
    form.error = 'That is not a Racine setup code. Copy it again from the other device.';
    render();
    return;
  }
  form.busy = true;
  form.error = null;
  render();
  try {
    await connect(settings);
    Object.assign(form, { code: '', url: '', anonKey: '', secret: '', showCode: false });
  } catch (error) {
    form.error = error.message || errorMessage(error);
  } finally {
    form.busy = false;
    render();
  }
});

on('sync.now', () => syncNow());

on('sync.showCode', async () => {
  const cfg = loadConfig();
  if (!cfg) return;
  form.showCode = true;
  form.copied = false;
  try {
    await navigator.clipboard.writeText(encodeSetupCode(cfg));
    form.copied = true;
  } catch {
    /* clipboard refused: the code is shown to copy by hand */
  }
  render();
});

on('sync.replaceCloud', async () => {
  if (!window.confirm("Replace the cloud's copy with this device's? Your other devices will receive this one.")) return;
  try {
    await replaceCloud();
  } catch (error) {
    window.alert(errorMessage(error));
  }
});

on('sync.disconnect', () => {
  if (!window.confirm('Disconnect this device from sync? Its data stays here; nothing is deleted in the cloud.')) return;
  form.showCode = false;
  disconnect();
});

/** Strict private mode: forget the sync settings on this device. */
export function disconnectForStrictMode() {
  if (loadConfig()) disconnect();
}

function statusLine() {
  const status = syncStatus();
  if (status === 'conflict') return 'Paused — choose below which data to keep.';
  if (status === 'offline')
    return isPending()
      ? `Changes saved here, not sent yet. ${errorMessage(syncState.lastError)}`
      : errorMessage(syncState.lastError);
  if (status === 'sending') return 'Sending your changes…';
  if (status === 'checking') return 'Checking…';
  return `Up to date · checked ${since(syncState.lastSuccessAt)}`;
}

function Connected(cfg) {
  return html`<div class="space-y-4">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="text-sm font-medium">Sync is on</div>
        <div class="mt-0.5 text-2xs leading-relaxed text-muted">${statusLine()}</div>
      </div>
      ${GhostButton({ click: onClick('sync.now') }, 'Sync now')}
    </div>

    ${syncState.conflict && ConflictChoices()}

    <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-2xs">
      <dt class="text-muted">Sync ID</dt><dd class="text-right font-medium tracking-wide">${syncId(cfg)}</dd>
      <dt class="text-muted">Last sent from here</dt><dd class="text-right">${since(cfg.lastSentAt)}</dd>
      <dt class="text-muted">Last received here</dt><dd class="text-right">${since(cfg.lastReceivedAt)}</dd>
      <dt class="text-muted">Changes waiting</dt><dd class="text-right">${isPending() ? 'yes' : 'no'}</dd>
    </dl>
    <p class="text-2xs leading-relaxed text-muted">
      Every device must show the same Sync ID. A different one means a different secret: disconnect
      it and join again with the setup code.
    </p>

    <div class="space-y-2 border-t border-line pt-3">
      <div class="text-xs font-medium">Add another device</div>
      <p class="text-2xs leading-relaxed text-muted">
        Copy the setup code, send it to yourself (AirDrop, Notes), and paste it on the other device
        under Review → Settings → Cloud sync.
      </p>
      ${GhostButton({ click: onClick('sync.showCode') }, form.copied ? 'Copied — copy again' : 'Copy setup code')}
      ${form.showCode &&
      html`<textarea readonly data-key="sync-code-out" class="${inputCls} h-20 font-mono text-2xs">${encodeSetupCode(cfg)}</textarea>`}
      <p class="text-2xs text-muted">Keep it private: like a password, it opens your data.</p>
    </div>

    <div class="space-y-2 border-t border-line pt-3">
      <p class="truncate text-2xs text-muted">Connected to ${cfg.url}</p>
      <div class="flex flex-wrap gap-2">
        ${GhostButton({ click: onClick('sync.replaceCloud') }, "Replace the cloud with this device's data")}
        ${GhostButton({ click: onClick('sync.disconnect') }, 'Disconnect')}
      </div>
    </div>
  </div>`;
}

function NotConnected() {
  const tab = (mode, label) =>
    html`<button type="button" ${onClick('sync.mode', mode)} class="${
      form.mode === mode ? 'rounded-md bg-ink px-2.5 py-1 text-xs text-page' : 'rounded-md px-2.5 py-1 text-xs text-muted'
    }">${label}</button>`;
  return html`<div class="space-y-3">
    <p class="text-xs leading-relaxed text-muted">
      Keeps your people identical on your Mac and your iPhone, through your own Supabase project.
      Changes go up as you make them and reach the other device within seconds. Racine opened in
      Safari and Racine added to the Dock or Home Screen count as separate devices.
    </p>
    <div class="flex gap-1">${tab('code', 'I have a setup code')}${tab('manual', 'First device')}</div>
    ${form.mode === 'code'
      ? html`<textarea data-key="sync-code-in" placeholder="racine-sync:…" autocapitalize="off" autocorrect="off" spellcheck="false" class="${inputCls} h-20 font-mono text-2xs" ${onInput('sync.field', 'code')}>${form.code}</textarea>
          <p class="text-2xs leading-relaxed text-muted">From a device already syncing: Review → Settings → Cloud sync → Copy setup code.</p>`
      : html`${Field(
            { label: 'Project URL' },
            html`<input data-key="sync-url" class="${inputCls}" placeholder="https://xxxx.supabase.co" autocapitalize="off" autocorrect="off" spellcheck="false" value="${form.url}" ${onInput('sync.field', 'url')}>`,
          )}
          ${Field(
            { label: 'Anon public key' },
            html`<input data-key="sync-key" type="password" class="${inputCls}" placeholder="eyJ… or sb_publishable_…" value="${form.anonKey}" ${onInput('sync.field', 'anonKey')}>`,
          )}
          ${Field(
            { label: 'Your secret', hint: `At least ${MIN_SECRET_LENGTH} characters. It is the key to your data: keep it private.` },
            html`<div class="flex gap-2">
              <input data-key="sync-secret" type="password" class="${inputCls}" placeholder="A long private code" value="${form.secret}" ${onInput('sync.field', 'secret')}>
              ${GhostButton({ click: onClick('sync.generate') }, 'Generate')}
            </div>`,
          )}`}
    ${form.error && html`<p class="text-xs text-alert" role="alert">${form.error}</p>`}
    ${PrimaryButton({ click: onClick('sync.connect'), disabled: form.busy }, form.busy ? 'Connecting…' : 'Connect')}
  </div>`;
}

export function CloudSyncCard() {
  const cfg = loadConfig();
  return Card({}, cfg ? Connected(cfg) : NotConnected());
}
