import { useEffect, useRef, useState } from 'react';
import { createRecognizer } from '../../lib/speech';
import { Icon } from '../../components/Icon';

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
    return <span className="text-2xs text-muted">Voice input not supported here</span>;
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
        recording ? 'animate-pulse border-alert text-alert' : 'border-line text-muted'
      }`}
    >
      <Icon name="mic" size={14} />
      {recording ? 'Stop' : 'Voice note'}
    </button>
  );
}
