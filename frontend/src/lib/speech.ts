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

export type Gender = 'male' | 'female';

type SpeakOptions = {
  from?: number; pitch?: number; voiceIndex?: number;
  /** A man's or woman's voice for the speaker, where the browser has one. */
  gender?: Gender;
  onSentence?: (i: number) => void; onEnd?: () => void; onError?: () => void;
  /** Called as each word starts, where the browser reports it; charIndex is within the sentence. */
  onWord?: (sentence: number, charIndex: number) => void;
};

const NATURAL = /natural|neural|online|google|premium|enhanced/i;

// Voice names as Windows, macOS, Chrome and Edge give them.
const FEMALE = /\b(female|woman|zira|aria|jenny|michelle|sonia|libby|maisie|natasha|clara|emma|ava|hazel|susan|samantha|karen|moira|tessa|fiona|victoria|allison|serena|heera|neerja|swara|catherine|ashley|cora|elizabeth|jane|nancy|sara|amber|ana|linda|joanna|salli|kendra|kimberly|ivy|ruth|olivia|emily)\b/i;
const MALE = /\b(male|man|david|mark|guy|ryan|george|christopher|eric|roger|steffan|brian|andrew|davis|jason|tony|thomas|daniel|alex|fred|oliver|arthur|ravi|prabhat|madhur|liam|william|james|aaron|matthew|justin|joey|kevin|russell|connor|mitchell)\b/i;
const isGender = (v: SpeechSynthesisVoice, g: Gender) => (g === 'female' ? FEMALE.test(v.name) : MALE.test(v.name) && !FEMALE.test(v.name));

/** A different, natural-sounding voice for each speaker, starting with the one the learner chose. */
function voiceFor(chosen: string, index?: number, gender?: Gender) {
  const all = englishVoices();
  const mine = all.find((v) => v.voiceURI === chosen);
  if (gender) {
    const natural = (v: SpeechSynthesisVoice) => Number(v === mine) * 2 + Number(NATURAL.test(v.name));
    const matching = all.filter((v) => isGender(v, gender)).sort((a, b) => natural(b) - natural(a));
    if (matching.length) return matching[(index ?? 0) % matching.length];
  }
  if (index === undefined) return mine;
  const rest = all.filter((v) => v !== mine).sort((a, b) => Number(NATURAL.test(b.name)) - Number(NATURAL.test(a.name)));
  const pool = mine ? [mine, ...rest] : rest;
  return pool.length ? pool[index % pool.length] : undefined;
}

export function speak(text: string, { from = 0, pitch = 1, voiceIndex, gender, onSentence, onWord, onEnd, onError }: SpeakOptions = {}) {
  stopSpeaking();
  const mine = current;
  const parts = sentences(text);
  const narrator = getNarrator();
  const voice = voiceFor(narrator.voice, voiceIndex, gender);
  // With no man's or woman's voice installed, a gentle pitch change keeps the speakers apart.
  const tone = gender && !(voice && isGender(voice, gender)) ? (gender === 'male' ? 0.85 : 1.12) : 1;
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
    u.pitch = pitch * tone;
    u.onstart = () => { if (mine === current) clearTimeout(watchdog); };
    u.onend = () => next(i + 1);
    u.onboundary = (e: { name?: string; charIndex: number }) => {
      if (mine === current && e.name === 'word') onWord?.(i, e.charIndex);
    };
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
