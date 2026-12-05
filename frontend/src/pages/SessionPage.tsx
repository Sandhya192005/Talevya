import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { asMode, type Level, type Message, type Mode, type Session } from '../api/types';
import { AskPanel } from '../components/AskPanel';
import { GuideAvatar } from '../components/Guide';
import { ErrorNote, Loading, Start } from '../components/ui';
import { DiagramView } from '../features/diagram/DiagramView';
import { TextView } from '../features/text/TextView';
import { VideoPlayer } from '../features/video/VideoPlayer';
import { VoiceView } from '../features/voice/VoiceView';
import { useAction, useLoad } from '../lib/hooks';

const MODES: Record<Mode, [string, string]> = {
  text: ['Text', 'A clear explainer: definition, a real-world comparison, before and after, and real uses.'],
  voice: ['Voice', 'Your guides talk you through it, podcast style. Ask questions out loud.'],
  video: ['Video', 'A short explainer video, then explore the real architecture.'],
};

const LEVELS: Record<Level, [string, string]> = {
  beginner: ['Beginner', 'Everyday words, no jargon, just the core idea.'],
  intermediate: ['Moderate', 'Real terms, how the parts work together, common commands.'],
  advanced: ['Advanced', 'Internals, trade-offs, failure modes and production practice.'],
};

/** Each level asks the AI for a different lesson; lessons already made at a level are kept for comparing. */
function LevelPicker({ level, mode, made, busy, onPick }: {
  level: Level; mode: Mode; made: Session['made']; busy: boolean; onPick: (l: Level) => void;
}) {
  return (
    <div className="level-picker">
      <div className="level-row" role="group" aria-label="Difficulty level">
        <span className="level-label">Difficulty</span>
        {(Object.keys(LEVELS) as Level[]).map((l) => {
          const ready = made?.[l]?.includes(mode);
          return (
            <button key={l} type="button" aria-pressed={l === level} disabled={busy} className={l === level ? 'level on' : 'level'}
              title={LEVELS[l][1]} onClick={() => l !== level && onPick(l)}>
              {LEVELS[l][0]}{ready && <span className="level-ready" aria-label={`${LEVELS[l][0]} ${mode} lesson ready`}> ✓</span>}
            </button>
          );
        })}
      </div>
      <p className="level-hint">{LEVELS[level][1]} Switch level to get a lesson written for it; ✓ marks levels already made, so you can compare.</p>
    </div>
  );
}

export function SessionPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, error } = useLoad<Session>(`/sessions/${id}/`);
  if (!data) return <main>{error ? <ErrorNote text={error} /> : <Loading />}</main>;
  return <Learn key={data.id} initial={data} start={asMode(params.get('mode')) ?? 'text'} />;
}

function Learn({ initial, start }: { initial: Session; start: Mode }) {
  const [s, setS] = useState(initial);
  const [mode, setMode] = useState<Mode>(start);
  const { busy, error, run } = useAction();
  // Remembers which mode is being created, so switching tabs does not mix up messages.
  const [target, setTarget] = useState<Mode>(start);
  const create = () => run(async () => {
    setTarget(mode);
    const lesson = await api.post<Session['lessons'][Mode]>(`/sessions/${s.id}/lessons/${mode}/`);
    setS((p) => {
      const at = p.level ?? 'intermediate';
      const made = { ...p.made, [at]: [...new Set([...(p.made?.[at] ?? []), mode])] };
      return { ...p, lessons: { ...p.lessons, [mode]: lesson }, made };
    });
  });
  const switching = useAction();
  const level: Level = s.level ?? 'intermediate';
  const pickLevel = (l: Level) => switching.run(async () => {
    setS(await api.patch<Session>(`/sessions/${s.id}/`, { level: l }));
  });
  const onMessages = (added: Message[]) => setS((p) => ({ ...p, messages: [...p.messages, ...added] }));
  const { text, voice, video } = s.lessons;
  return (
    <main>
      <h1>{s.title}</h1>
      <div className="presenters">
        {s.characters.map((c) => (
          <span key={c.id} className="presenter"><GuideAvatar role={c.kind} size={36} /> <strong>{c.name}</strong> {c.role}</span>
        ))}
      </div>
      {s.source_text && <details className="card"><summary>Original scanned text</summary><p>{s.source_text}</p></details>}
      <div className="tabs" role="group" aria-label="Learning mode">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} aria-pressed={m === mode} disabled={busy} className={m === mode ? 'tab on' : 'tab'}
            onClick={() => setMode(m)}>{MODES[m][0]}</button>
        ))}
      </div>
      <LevelPicker level={level} mode={mode} made={s.made} busy={busy || switching.busy} onPick={pickLevel} />
      {switching.error && <p className="error" role="alert">{switching.error}</p>}
      {!s.lessons[mode] && (
        <Start title={`${MODES[mode][0]} · ${LEVELS[level][0]}`} text={MODES[mode][1]} busy={busy} error={target === mode ? error : ''} onStart={create} />
      )}
      {mode === 'text' && text && <TextView key={level} lesson={text} guides={s.characters} />}
      {mode === 'voice' && voice && <VoiceView key={level} session={s.id} lesson={voice} onMessages={onMessages} />}
      {mode === 'video' && video && (
        <>
          <VideoPlayer key={level} level={level} lesson={video} session={s.id} pictures={s.pictures ?? []} onMessages={onMessages}
            onPicture={(k) => setS((p) => ({ ...p, pictures: [...new Set([...(p.pictures ?? []), k])] }))} />
          <DiagramView session={s.id} diagrams={s.diagrams}
            onAdd={(d) => setS((p) => ({ ...p, diagrams: [...p.diagrams, d] }))} />
        </>
      )}
      {s.lessons[mode] && <AskPanel session={s.id} messages={s.messages} onMessages={onMessages} />}
    </main>
  );
}
