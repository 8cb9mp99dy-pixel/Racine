import { useEffect, useRef, useState } from 'react';
import { createRecognizer } from '../../lib/speech';

/** Mic button that appends a live transcript to a text field (Web Speech API). */
export function VoiceNoteButton(props: { onText: (text: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [supported, setSupported] = useState(true);
  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);

  useEffect(() => () => recRef.current?.stop(), []);

  const toggle = () => {
    if (recording) {
      recRef.current?.stop();
      setRecording(false);
      return;
    }
    const rec = createRecognizer(props.onText, () => setRecording(false));
    if (!rec) {
      setSupported(false);
      return;
    }
    recRef.current = rec;
    rec.start();
    setRecording(true);
  };

  if (!supported) {
    return <span className="text-[10px] text-gray-400">Voice input not supported here</span>;
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
        recording
          ? 'animate-pulse bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
      }`}
    >
      {recording ? '■ Stop' : '🎤 Voice note'}
    </button>
  );
}
