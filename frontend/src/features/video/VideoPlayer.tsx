import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { api, newId } from '../../api/client';
import type { Message, VideoLesson } from '../../api/types';
import { GuideAvatar, roleTitle } from '../../components/Guide';
import { ErrorNote, Loading } from '../../components/ui';
import { useAction } from '../../lib/hooks';
import { canSpeak, getNarrator, sentences, speak, stopSpeaking } from '../../lib/speech';
import { VideoQuiz } from './VideoQuiz';
import { SceneDiagram } from './SceneDiagram';
import { asPose, Teacher, type Pose } from './Teacher';
import { clock, genderOf, guideOf, isExplainer, pitchFor, readingMs, sceneStarts } from './story';

const KINDS: Record<string, string> = {
  title: 'Intro', diagram: 'How it works', analogy: 'Real-world comparison', summary: 'Takeaway',
};
const MAX_PICTURES = 16;
const WORD_MS = 380;
const key = (scene: number, line: number) => `${scene}:${line}`;

/** Draws the doodle for each line in the background, two at a time, in the order they will be watched. */
function usePictures(session: number | undefined, lesson: VideoLesson, pictures: string[], onPicture?: (k: string) => void, level?: string) {
  const wanted = useMemo(() => lesson.scenes.flatMap((s, i) => s.lines.map((l, j) => (l.picture?.trim() ? key(i, j) : '')))
    .filter(Boolean).slice(0, MAX_PICTURES), [lesson]);
  const have = useRef(pictures);
  const report = useRef(onPicture);
  useEffect(() => { have.current = pictures; report.current = onPicture; });
  const [state, setState] = useState({ busy: false, failed: [] as string[] });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (session === undefined) return;
    let alive = true;
    const queue = wanted.filter((k) => !have.current.includes(k));
    if (!queue.length) return;
    const failed: string[] = [];
    const worker = async () => {
      while (alive && queue.length) {
        const k = queue.shift()!;
        const [s, l] = k.split(':');
        try {
          await api.post(`/sessions/${session}/pictures/${s}/${l}/${atLevel(level)}`, { request_id: newId() });
          if (alive) report.current?.(k);
        } catch {
          failed.push(k);
        }
      }
    };
    (async () => {
      setState({ busy: true, failed: [] });
      await Promise.all([worker(), worker()]);
      if (alive) setState({ busy: false, failed });
    })();
    return () => { alive = false; };
  }, [session, wanted, round, level]);

  const drawn = wanted.filter((k) => pictures.includes(k)).length;
  return { ...state, drawn, total: wanted.length, retry: () => setRound((r) => r + 1) };
}

type Props = {
  lesson: VideoLesson; session?: number; pictures?: string[]; onPicture?: (k: string) => void;
  onMessages?: (added: Message[]) => void;
  /** The difficulty level of this video; its pictures are drawn for that level. */
  level?: string;
};

const atLevel = (level?: string) => (level ? `?level=${level}` : '');

/** The lesson is paused while the learner asks a question. */
type Stop = { kind: 'hand'; question: string; reply: string };

export function VideoPlayer(props: Props) {
  if (!isExplainer(props.lesson)) {
    return (
      <section className="card">
        <h2>{props.lesson.title}</h2>
        <p>This video was made in an earlier style. Start a new session on this topic to get the new explainer video.</p>
      </section>
    );
  }
  return <Player {...props} />;
}

function Player({ lesson, session, pictures = [], onPicture, onMessages, level }: Props) {
  const starts = useMemo(() => sceneStarts(lesson), [lesson]);
  const total = lesson.scenes.reduce((n, s) => n + s.lines.length, 0);
  const before = useMemo(() => lesson.scenes.map((_, i) => lesson.scenes.slice(0, i).reduce((n, s) => n + s.lines.length, 0)), [lesson]);
  // Videos made before the end-of-video quiz kept their questions in the scenes.
  const quiz = useMemo(() => lesson.quiz?.length ? lesson.quiz : lesson.scenes.flatMap((s) => s.checks ?? []), [lesson]);
  const [finished, setFinished] = useState(false);
  const quizRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ scene: 0, line: 0 });
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(!canSpeak());
  const [subtitles, setSubtitles] = useState(true);
  // What the board shows when a line has an AI picture: the picture, or the diagram with its highlighted parts.
  const [board, setBoard] = useState<'picture' | 'diagram'>('picture');
  const [cursor, setCursor] = useState({ key: '', sentence: -1, word: -1, start: 0, exact: false });
  const [full, setFull] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [saying, setSaying] = useState(false);
  const asking = useAction();
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion() ?? false;
  const drawing = usePictures(session, lesson, pictures, onPicture, level);

  const scene = lesson.scenes[at.scene];
  const line = scene.lines[at.line];
  const lineKey = key(at.scene, at.line);
  const speaker = guideOf(lesson, line.speaker);
  // The guide the learner chose presents the scene, as a full-body teacher with their own voice.
  const teacher = guideOf(lesson, scene.guide) ?? speaker ?? lesson.guides[0];
  const lastLine = at.line === scene.lines.length - 1;
  const ended = lastLine && at.scene === lesson.scenes.length - 1;
  const voiceIndex = speaker ? lesson.guides.indexOf(speaker) : lesson.guides.length;
  const pitch = pitchFor(speaker?.role);
  const gender = genderOf(speaker?.role);
  const progress = ((before[at.scene] + at.line + 1) / total) * 100;

  useEffect(() => {
    if (!playing) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      if (!live) return;
      live = false;
      // The lesson plays through without interruptions; the quiz comes after the last scene.
      if (ended) {
        setPlaying(false);
        setFinished(true);
      }
      else if (lastLine) setAt({ scene: at.scene + 1, line: 0 });
      else setAt({ scene: at.scene, line: at.line + 1 });
    };
    // Words are highlighted from the browser's word events when it sends them, otherwise by estimate.
    const wordMs = muted ? WORD_MS : WORD_MS / getNarrator().rate;
    const tick = setInterval(() => setCursor((c) => (c.exact || c.key !== lineKey ? c
      : { ...c, word: Math.floor((Date.now() - c.start) / wordMs) })), 120);
    const begin = (sentence: number) => setCursor({ key: lineKey, sentence, word: 0, start: Date.now(), exact: false });
    if (muted) {
      begin(-1);
      timer = setTimeout(next, readingMs(line.text));
    } else {
      // Some browsers never report that speech ended, so a generous timer moves on regardless.
      timer = setTimeout(next, readingMs(line.text) * 2 + 6000);
      speak(line.text, {
        pitch,
        voiceIndex,
        gender,
        onSentence: (n) => { if (live) begin(n); },
        onWord: (n, charIndex) => {
          if (!live) return;
          const word = (sentences(line.text)[n] ?? '').slice(0, charIndex).split(/\s+/).filter(Boolean).length;
          setCursor((c) => ({ ...c, key: lineKey, sentence: n, word, exact: true }));
        },
        onEnd: () => {
          clearTimeout(timer);
          timer = setTimeout(next, 400);
        },
        onError: () => {
          clearTimeout(timer);
          begin(-1);
          timer = setTimeout(next, readingMs(line.text));
        },
      });
    }
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(tick);
      stopSpeaking();
    };
  }, [at, line, lineKey, ended, lastLine, muted, pitch, gender, playing, voiceIndex]);

  // Bring the quiz into view when the video finishes.
  useEffect(() => {
    if (finished && quiz.length) quizRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [finished, quiz.length]);

  // What the teacher says while the lesson is paused for you.
  const reply = stop?.reply ?? '';
  const said = !stop ? '' : reply || 'Yes? What would you like to ask?';
  const teacherIndex = Math.max(0, lesson.guides.indexOf(teacher));
  useEffect(() => {
    if (!said || muted) return;
    speak(said, {
      pitch: pitchFor(teacher?.role),
      voiceIndex: teacherIndex,
      gender: genderOf(teacher?.role),
      onSentence: () => setSaying(true),
      onEnd: () => setSaying(false),
      onError: () => setSaying(false),
    });
    return () => { stopSpeaking(); setSaying(false); };
  }, [said, muted, teacher, teacherIndex]);

  useEffect(() => {
    const change = () => setFull(!!stage.current && document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void stage.current?.requestFullscreen?.();
  };

  const toggle = () => {
    if (!playing && ended) setAt({ scene: 0, line: 0 });
    setStop(null);
    setPlaying(!playing);
  };
  const go = (n: number) => { setStop(null); setAt({ scene: n, line: 0 }); };
  const resume = () => {
    setStop(null);
    setPlaying(true);
  };
  const raise = () => { setPlaying(false); setStop({ kind: 'hand', question: '', reply: '' }); };
  const ask = (question: string) => asking.run(async () => {
    const answer = await api.post<Message>(`/sessions/${session}/ask/`, { request_id: newId(), message: question });
    onMessages?.([{ id: -answer.id, role: 'learner', text: question }, answer]);
    setStop((s) => (s?.kind === 'hand' ? { ...s, reply: answer.text } : s));
  });

  const pose: Pose = stop ? (asking.busy ? 'think' : reply ? 'explain' : 'ask')
    : playing ? asPose(line.action, line.picture?.trim() ? 'draw' : 'explain')
      : ended && finished ? 'cheer' : 'idle';
  // The caption shows the sentence being spoken and marks the current word.
  const following = playing && cursor.key === lineKey;
  const spoken = following && cursor.sentence >= 0 ? sentences(line.text)[cursor.sentence] ?? line.text : line.text;
  const words = spoken.split(/\s+/).filter(Boolean);
  const current = following ? Math.min(cursor.word, words.length - 1) : -1;
  const picture = session !== undefined && pictures.includes(lineKey) ? `/api/sessions/${session}/pictures/${at.scene}/${at.line}/${atLevel(level)}` : undefined;
  const hasDiagram = scene.parts.length > 0;
  const showPicture = !!picture && (board === 'picture' || !hasDiagram);
  const waiting = !picture && board === 'picture' && drawing.busy && !!line.picture?.trim();
  const draws = playing && pose === 'draw' && !reduced;

  return (
    <section className="card player">
      <h2>{lesson.title}</h2>
      <p className="muted">
        {`Taught by ${lesson.guides.map((g) => `${g.name}, ${roleTitle(g.role)}`).join(' and ')}. You can raise your hand at any time${quiz.length ? `, and a ${quiz.length}-question quiz follows the video` : ''}.`}
      </p>
      <div ref={stage} className={full ? 'xstage full' : 'xstage'} onDoubleClick={fullscreen}>
        <div className="x-frame" role="group" aria-label={`Scene ${at.scene + 1} of ${lesson.scenes.length}: ${scene.heading}`}>
          <div className="x-head">
            <span className="x-kind">{KINDS[scene.kind] ?? ''}</span>
            <h3 className={scene.heading.length > 48 ? 'longer' : scene.heading.length > 32 ? 'long' : undefined}>
              <span className="marker">{scene.heading}</span>
            </h3>
            {(scene.highlight || scene.caption) && <p className="x-caption">{scene.highlight || scene.caption}</p>}
          </div>
          <div className="x-card">
            <AnimatePresence initial={false}>
              {showPicture ? (
                <motion.img key={picture} className="x-doodle" src={picture} alt={line.picture}
                  initial={reduced ? false : draws ? { clipPath: 'inset(0 100% 0 0)', scale: 1 } : { opacity: 0, scale: 1.01 }}
                  animate={{ opacity: 1, clipPath: 'inset(0 0% 0 0)', scale: reduced ? 1 : 1.05 }} exit={{ opacity: 0 }}
                  transition={{ opacity: { duration: 0.45 }, clipPath: { duration: 2.2, ease: 'easeInOut' }, scale: { duration: 9, ease: 'linear' } }} />
              ) : (
                <motion.div key={`d${at.scene}`} className={hasDiagram ? 'x-fallback' : 'x-fallback plain'} initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                  {hasDiagram ? <SceneDiagram scene={scene} line={at.line} reduced={reduced} topic={lesson.title} /> : (
                    // Title and takeaway scenes often have nothing to draw: show the idea itself, big and clear.
                    <div className={`x-titlecard ${scene.kind}`}>
                      <span className="x-titlecard-icon" aria-hidden>{scene.kind === 'summary' ? '✓' : scene.kind === 'title' ? '▶' : '✦'}</span>
                      <p className="x-titlecard-main">
                        {scene.kind === 'title' ? lesson.title : scene.highlight || scene.caption || scene.heading}
                      </p>
                      {scene.kind === 'title' && (
                        <p className="x-titlecard-sub">with {lesson.guides.map((g) => g.name).join(' and ')}</p>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            {waiting && <span className="x-drawing"><span className="spinner" /> Drawing this picture…</span>}
            {hasDiagram && (
              <div className="x-board" role="group" aria-label="Show on the board">
                <button type="button" aria-pressed={showPicture} disabled={!picture}
                  title={picture ? 'Show the picture' : 'This line has no picture'} onClick={() => setBoard('picture')}>
                  <span aria-hidden>🖼️</span> Picture
                </button>
                <button type="button" aria-pressed={!showPicture} title="Show the diagram, with the parts being talked about highlighted"
                  onClick={() => setBoard('diagram')}>
                  <span aria-hidden>📊</span> Diagram
                </button>
              </div>
            )}
          </div>
          <Teacher role={teacher.role} pose={pose} name={teacher.name} talking={(playing && speaker === teacher) || saying} />
          {stop && (
            <div className="x-pause" role="group" aria-label="Ask your teacher">
              <span className="x-kind">Your question</span>
              {reply ? (
                <>
                  <p className="x-q">{stop.question}</p>
                  <p className="x-feedback" aria-live="polite"><strong>{teacher.name}:</strong> {reply}</p>
                  <div className="row">
                    <button onClick={resume}>Back to the lesson</button>
                    <button className="ghost" onClick={() => setStop({ kind: 'hand', question: '', reply: '' })}>Ask another</button>
                  </div>
                </>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); if (stop.question.trim()) void ask(stop.question.trim()); }}>
                  <label htmlFor="hand">Ask {teacher.name} about “{scene.heading}”</label>
                  <textarea id="hand" rows={2} maxLength={1500} value={stop.question} autoFocus
                    onChange={(e) => setStop({ ...stop, question: e.target.value })} />
                  <ErrorNote text={asking.error} />
                  {asking.busy ? <Loading text={`${teacher.name} is thinking…`} /> : (
                    <div className="row">
                      <button disabled={!stop.question.trim()}>Ask</button>
                      <button type="button" className="ghost" onClick={resume}>Back to the lesson</button>
                    </div>
                  )}
                </form>
              )}
            </div>
          )}
          {subtitles && !stop && (
            <p className={speaker ? 'x-cc' : 'x-cc narrator'}>
              {speaker && speaker !== teacher && <GuideAvatar role={speaker.role} size={30} talking={playing} />}
              <span>
                <strong className="who">{speaker ? speaker.name : 'Narrator'}</strong>{' '}
                <span className="line">
                  {words.map((w, i) => <Fragment key={i}>{i > 0 && ' '}<span className={i === current ? 'on' : undefined}>{w}</span></Fragment>)}
                </span>
              </span>
            </p>
          )}
          <span className="x-chip time">{clock(starts[at.scene])}</span>
          {drawing.busy && <span className="x-chip status">Drawing pictures {drawing.drawn}/{drawing.total}</span>}
          {session !== undefined && !stop && (
            <button className="x-hand" onClick={raise} aria-label="Raise your hand" title="Raise your hand to ask a question">✋</button>
          )}
          <button className="x-full" onClick={fullscreen} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
            </svg>
          </button>
          <div className="x-progress" style={{ width: `${progress}%` }} aria-hidden />
        </div>
      </div>
      <input type="range" aria-label="Scene" min={0} max={lesson.scenes.length - 1} value={at.scene}
        onChange={(e) => go(Number(e.target.value))} />
      <div className="row">
        <button onClick={toggle}>{playing ? '⏸ Pause' : ended && !stop ? '↻ Watch again' : '▶ Play'}</button>
        <button className="ghost" disabled={!at.scene} onClick={() => go(at.scene - 1)}>Previous scene</button>
        <button className="ghost" disabled={at.scene === lesson.scenes.length - 1} onClick={() => go(at.scene + 1)}>Next scene</button>
        {session !== undefined && <button className="ghost" disabled={!!stop} onClick={raise}>✋ Raise hand</button>}
        {canSpeak() && (
          <button className="ghost" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
            {muted ? 'Voice off' : 'Voice on'}
          </button>
        )}
        <button className="ghost" aria-pressed={subtitles} onClick={() => setSubtitles(!subtitles)}>
          {subtitles ? 'Subtitles on' : 'Subtitles off'}
        </button>
        <button className="ghost" onClick={fullscreen}>{full ? 'Exit full screen' : 'Full screen'}</button>
        <span className="muted">Scene {at.scene + 1} of {lesson.scenes.length}</span>
        {quiz.length > 0 && !finished && (
          <button className="ghost" onClick={() => { setPlaying(false); setFinished(true); }}>Skip to quiz</button>
        )}
      </div>
      {!drawing.busy && drawing.failed.length > 0 && (
        <div className="row">
          <span className="muted">{drawing.failed.length} picture{drawing.failed.length > 1 ? 's' : ''} could not be drawn; a diagram is shown instead.</span>
          <button className="ghost" onClick={drawing.retry}>Try again</button>
        </div>
      )}
      {finished && quiz.length > 0 && <div ref={quizRef}><VideoQuiz questions={quiz} /></div>}
      <details>
        <summary>Full script</summary>
        {lesson.scenes.map((s, i) => (
          <div key={i}>
            <h3>{i + 1}. {s.heading}</h3>
            {s.lines.map((l, j) => <p key={j}><strong>{guideOf(lesson, l.speaker)?.name ?? 'Narrator'}:</strong> {l.text}</p>)}
          </div>
        ))}
      </details>
    </section>
  );
}
