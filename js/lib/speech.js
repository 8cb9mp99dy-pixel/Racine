// Thin wrapper over the Web Speech API (Chrome/Safari). Returns null when
// unsupported so the UI can hide the mic button.
export function createRecognizer(onText, onEnd) {
    const w = window;
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor)
        return null;
    const rec = new Ctor();
    rec.lang = navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
        const parts = [];
        for (let i = 0; i < event.results.length; i++) {
            parts.push(event.results[i][0].transcript);
        }
        onText(parts.join(' ').trim());
    };
    rec.onend = onEnd;
    rec.onerror = onEnd;
    return rec;
}
