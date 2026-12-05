// Start-up: load the data, draw the app, wire the global keys. Anything
// that throws while loading or drawing lands on the crash screen, which
// always offers a copy of the data (Trackr's pattern).

import * as store from './store.js';
import { startSync } from './sync.js';
import { esc, listen, render, renderNow, setDrawer, setErrorReporter, setRoot } from './ui/core.js';
import { nav, pop, setPaletteOpen, setTab } from './ui/nav.js';
import { App } from './shell.js';
import { startNotificationChecks } from './lib/notify.js';
import { isDark, startTheme } from './lib/theme.js';

const root = document.getElementById('root');
let loadFailed = false;

function crashScreen(error) {
  // Inline styles only: this must work even if the stylesheet is the problem.
  const dark = isDark();
  const ink = dark ? '#eeeeec' : '#171717';
  const muted = dark ? '#8c8c91' : '#8a8a86';
  const line = dark ? '#2a2a2d' : '#e8e8e6';
  const button = `font:inherit;font-size:14px;padding:10px 16px;border-radius:8px;border:1px solid ${line};background:none;color:${ink};cursor:pointer;margin:4px`;
  root.innerHTML = `<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font-family:-apple-system,system-ui,sans-serif;color:${ink}">
    <img src="assets/icons/logo.svg" width="64" height="64" alt="">
    <h1 style="font-size:18px;font-weight:600;margin:0">Something went wrong on this screen</h1>
    <p style="max-width:24rem;font-size:13px;line-height:1.5;color:${muted};margin:0">Your data is safe in this browser — nothing was lost. Reloading usually clears it. You can also download a copy of everything first.</p>
    <div>
      <button style="${button};background:${ink};color:${dark ? '#0c0c0d' : '#fff'};border-color:${ink}" data-crash="reload">Reload Racine</button>
      <button style="${button}" data-crash="home">Go to the globe</button>
      <button style="${button}" data-crash="backup">Download my data</button>
    </div>
    <details style="max-width:36rem;text-align:left;font-size:11px;color:${muted}"><summary style="cursor:pointer">Technical details</summary>
      <pre style="white-space:pre-wrap;border:1px solid ${line};border-radius:8px;padding:12px">${esc(error?.stack || error?.message || String(error))}</pre></details>
  </div>`;
}

root.addEventListener('click', (event) => {
  const action = event.target instanceof Element ? event.target.closest('[data-crash]')?.getAttribute('data-crash') : null;
  if (!action) return;
  if (action === 'reload') location.reload();
  if (action === 'home') {
    nav.overlays = [];
    setTab('map');
  }
  if (action === 'backup') {
    if (loadFailed) {
      // The data could not be read, so what is in memory is empty: hand over
      // exactly what localStorage holds instead.
      const raw = localStorage.getItem(store.STORAGE_KEY);
      store.downloadJson({ app: 'racine', raw }, `racine-raw-${new Date().toISOString().slice(0, 10)}.json`);
    } else store.downloadBackup();
  }
});

function draw() {
  try {
    renderNow();
  } catch (error) {
    console.error('Racine crashed while rendering', error);
    crashScreen(error);
  }
}

// A failed button or form shows a short message instead of taking the app down.
function toast(message) {
  const el = document.createElement('div');
  el.setAttribute('role', 'alert');
  el.className = 'fixed inset-x-3 bottom-24 z-[60] mx-auto max-w-sm rounded-xl bg-ink px-4 py-3 text-sm text-page shadow-2xl lg:bottom-8';
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 5000);
}

async function boot() {
  try {
    store.load();
  } catch (error) {
    console.error('Racine could not read its data', error);
    loadFailed = true;
    crashScreen(error);
    return;
  }
  startTheme(render);
  setRoot(root, App);
  listen(document);
  setErrorReporter((error) => {
    console.error(error);
    toast(`That didn't work: ${error?.message ?? error}`);
  });
  // Every change to the data redraws; rendering is batched to one frame.
  setDrawer(draw);
  store.subscribe(render);
  draw();
  // Sync starts once the photos are back in memory, so a copy taken from the
  // cloud keeps the pictures this device already has.
  store
    .hydratePhotos()
    .catch((error) => console.error('Photos could not be loaded', error))
    .finally(() => startSync());
  startNotificationChecks();
}

document.addEventListener('keydown', (event) => {
  // ⌘K / Ctrl+K opens the palette from anywhere, even over an open sheet.
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    setPaletteOpen(!nav.paletteOpen);
    return;
  }
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (nav.paletteOpen) {
    setPaletteOpen(false);
    return;
  }
  // The last sheet in the page is the topmost one (pickers open above forms).
  const closers = document.querySelectorAll('[data-sheet-close]');
  const last = closers[closers.length - 1];
  if (last) {
    event.preventDefault();
    last.click();
  } else if (nav.overlays.length) pop();
});

// Desktop: clicking the dimmed backdrop closes the sheet, like a macOS sheet.
document.addEventListener('click', (event) => {
  const sheet = event.target instanceof Element && event.target.hasAttribute('data-sheet') ? event.target : null;
  if (sheet && matchMedia('(min-width: 1024px)').matches) sheet.querySelector('[data-sheet-close]')?.click();
});

boot();
