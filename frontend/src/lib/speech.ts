export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Short pieces, because Chrome stops long utterances part-way. */
export const sentences = (text: string) =>
  (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean);

export type Narrator = { voice: string; rate: number };
const KEY = 'talevya-narrator';

export function getNarrator(): Narrator {
  try {
    const n = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { voice: typeof n.voice === 'string' ? n.voice : '', rate: [0.8, 1, 1.2].includes(n.rate) ? n.rate : 1 };
  } catch {
    return { voice: '', rate: 1 };
  }
}

export function setNarrator(n: Narrator) {
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {
    // Storage can be blocked; the default narrator still works.
  }
}

export const englishVoices = () =>
  canSpeak() ? window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en')) : [];

/** Voices often load late. Returns a function that stops watching. */
export function watchVoices(onChange: () => void) {
  const s = canSpeak() ? window.speechSynthesis : undefined;
  s?.addEventListener?.('voiceschanged', onChange);
  return () => s?.removeEventListener?.('voiceschanged', onChange);
}

let current = 0;
let watchdog: ReturnType<typeof setTimeout> | undefined;
export const START_LIMIT_MS = 5000;

export function stopSpeaking() {
  current++;
  clearTimeout(watchdog);
  if (canSpeak()) window.speechSynthesis.cancel();
}

type SpeakOptions = { from?: number; onSentence?: (i: number) => void; onEnd?: () => void; onError?: () => void };

export function speak(text: string, { from = 0, onSentence, onEnd, onError }: SpeakOptions = {}) {
  stopSpeaking();
  const mine = current;
  const parts = sentences(text);
  const narrator = getNarrator();
  const voice = englishVoices().find((v) => v.voiceURI === narrator.voice);
  const fail = () => {
    if (mine !== current) return;
    stopSpeaking();
    onError?.();
  };
  const next = (i: number) => {
    if (mine !== current) return; // stopped or replaced
    clearTimeout(watchdog);
    if (i >= parts.length) return onEnd?.();
    onSentence?.(i);
    const u = new SpeechSynthesisUtterance(parts[i]);
    u.lang = voice?.lang ?? 'en-US';
    if (voice) u.voice = voice;
    u.rate = narrator.rate;
    u.onstart = () => { if (mine === current) clearTimeout(watchdog); };
    u.onend = () => next(i + 1);
    u.onerror = fail;
    // A device with no working voice stays silent without reporting an error.
    watchdog = setTimeout(fail, START_LIMIT_MS);
    window.speechSynthesis.speak(u);
  };
  next(from);
}

type Result = { isFinal: boolean; [i: number]: { transcript: string } };
type Recognition = {
  lang: string; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionClass(): (new () => Recognition) | undefined {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
export const canListen = () => Boolean(recognitionClass());

const LISTEN_ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings, or type instead.',
  'service-not-allowed': 'Voice input is turned off in this browser. You can type instead.',
  'audio-capture': 'No microphone was found. Connect one, or type instead.',
  'no-speech': 'I did not hear anything. Try again.',
  network: 'Voice input needs an internet connection. You can type instead.',
};
export const listenError = (code: string) => LISTEN_ERRORS[code] ?? 'Voice input failed. You can type instead.';

type ListenOptions = {
  onInterim?: (t: string) => void; onText: (t: string) => void; onError: (m: string) => void; onEnd: () => void;
};

/** Listens for one phrase. `finish` uses what was heard so far; `cancel` throws it away. */
export function listen({ onInterim, onText, onError, onEnd }: ListenOptions) {
  stopSpeaking();
  let live = true;
  let failed = false;
  let heard = '';
  const r = new (recognitionClass()!)();
  r.lang = 'en-US';
  r.interimResults = true;
  r.onresult = (e) => {
    if (!live) return;
    heard = Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    onInterim?.(heard);
  };
  r.onerror = (e) => {
    if (!live || e.error === 'aborted') return;
    failed = true;
    onError(listenError(e.error));
  };
  r.onend = () => {
    if (!live) return;
    live = false;
    if (!failed && heard) onText(heard);
    else if (!failed) onError(listenError('no-speech'));
    onEnd();
  };
  try {
    r.start();
  } catch {
    live = false;
    onError(listenError(''));
    onEnd();
  }
  return {
    finish: () => r.stop(),
    cancel: () => {
      live = false;
      r.abort();
    },
  };
}

export type Command = 'next' | 'back' | 'repeat' | 'simpler' | 'play' | 'pause';
const COMMANDS: Record<Command, string[]> = {
  next: ['next', 'next part', 'go next', 'skip'],
  back: ['back', 'go back', 'previous'],
  repeat: ['repeat', 'again', 'repeat that', 'say that again'],
  simpler: ['simpler', 'make it simpler', 'explain simpler', 'simplify'],
  play: ['play', 'continue', 'go on', 'resume'],
  pause: ['pause', 'stop', 'wait'],
};

/** Short spoken controls, handled here so they never cost an AI request. */
export function parseCommand(said: string): Command | null {
  const t = said.toLowerCase().replace(/[^a-z ]/g, '').replace(/\bplease\b/g, '').trim();
  return (Object.keys(COMMANDS) as Command[]).find((c) => COMMANDS[c].includes(t)) ?? null;
}
