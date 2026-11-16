// Mic button that appends a live transcript to a text field (Web Speech
// API). Port of VoiceNoteButton.tsx. The transcript is reported to the
// owner's handler as its last argument:
//   VoiceNoteButton({ key: 'log-notes', change: ['log.voice'] })

import { cls, html, invoke, on, onClick, render } from './core.js';
import { Icon } from './components.js';
import { createRecognizer } from '../lib/speech.js';

/** key -> { recording, supported, recognizer } */
const buttons = new Map();

function stateOf(key) {
  if (!buttons.has(key)) buttons.set(key, { recording: false, supported: true, recognizer: null });
  return buttons.get(key);
}

on('voice.toggle', (event, el, key, change) => {
  const state = stateOf(key);
  if (state.recording) {
    state.recognizer?.stop();
    state.recording = false;
    render();
    return;
  }
  const [name, ...args] = change;
  const recognizer = createRecognizer(
    (text) => invoke(name, event, el, ...args, text),
    () => {
      state.recording = false;
      render();
    },
  );
  if (!recognizer) {
    state.supported = false;
    render();
    return;
  }
  state.recognizer = recognizer;
  recognizer.start();
  state.recording = true;
  render();
});

/** Stops a recording when its sheet closes. */
export function stopVoice(key) {
  const state = buttons.get(key);
  state?.recognizer?.stop();
  buttons.delete(key);
}

export function VoiceNoteButton({ key, change }) {
  const state = stateOf(key);
  if (!state.supported) return html`<span class="text-2xs text-muted">Voice input not supported here</span>`;
  return html`<button type="button" ${onClick('voice.toggle', key, change)} class="${cls(
    'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors',
    state.recording ? 'animate-pulse border-alert text-alert' : 'border-line text-muted',
  )}">
    ${Icon('mic', { size: 14 })}
    ${state.recording ? 'Stop' : 'Voice note'}
  </button>`;
}

/** Stops every recording — the sheet stack is being cleared (tab switch). */
export function stopAllVoice() {
  for (const key of [...buttons.keys()]) stopVoice(key);
}
