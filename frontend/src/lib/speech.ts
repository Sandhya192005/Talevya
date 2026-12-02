export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Short pieces, because Chrome stops long utterances part-way. */
export const sentences = (text: string) =>
  (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean);

let current = 0;

export function stopSpeaking() {
  current++;
  if (canSpeak()) window.speechSynthesis.cancel();
}

type Options = { from?: number; onSentence?: (i: number) => void; onEnd?: () => void; onError?: () => void };

export function speak(text: string, { from = 0, onSentence, onEnd, onError }: Options = {}) {
  stopSpeaking();
  const mine = current;
  const parts = sentences(text);
  const next = (i: number) => {
    if (mine !== current) return; // stopped or replaced
    if (i >= parts.length) return onEnd?.();
    onSentence?.(i);
    const u = new SpeechSynthesisUtterance(parts[i]);
    u.lang = 'en-US';
    u.rate = 0.97;
    u.onend = () => next(i + 1);
    u.onerror = () => {
      if (mine === current) onError?.();
    };
    window.speechSynthesis.speak(u);
  };
  next(from);
}

type Recognition = {
  lang: string; interimResults: boolean; start(): void; abort(): void;
  onresult: ((e: { results: { [i: number]: { [i: number]: { transcript: string } } } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionClass(): (new () => Recognition) | undefined {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
export const canListen = () => Boolean(recognitionClass());

/** Listens for one phrase. Returns a function that cancels. */
export function listen(onText: (t: string) => void, onError: (m: string) => void, onEnd: () => void) {
  stopSpeaking();
  const r = new (recognitionClass()!)();
  r.lang = 'en-US';
  r.interimResults = false;
  r.onresult = (e) => onText(e.results[0][0].transcript);
  r.onerror = (e) => {
    if (e.error === 'aborted') return;
    onError(
      e.error === 'not-allowed' ? 'Microphone access is blocked. You can type instead.'
        : e.error === 'no-speech' ? 'I did not hear anything. Try again.'
          : 'Voice input failed. You can type instead.',
    );
  };
  r.onend = onEnd;
  r.start();
  return () => r.abort();
}
