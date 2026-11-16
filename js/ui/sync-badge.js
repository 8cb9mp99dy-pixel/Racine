// Sync status chip. Everything stays on this device until cloud sync is
// added (phase 4), so for now it always reads "Local".

import { html } from './core.js';

export function SyncBadge() {
  return html`<span class="rounded-full border border-line px-2.5 py-1 text-2xs text-muted">Local</span>`;
}
