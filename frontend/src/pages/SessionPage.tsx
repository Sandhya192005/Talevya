import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Message, Mode, Session } from '../api/types';
import { AskPanel } from '../components/AskPanel';
import { ErrorNote, Loading, Start } from '../components/ui';
import { DiagramView } from '../features/diagram/DiagramView';
import { TextView } from '../features/text/TextView';
import { VideoPlayer } from '../features/video/VideoPlayer';
import { VoiceView } from '../features/voice/VoiceView';
import { useAction, useLoad } from '../lib/hooks';

const MODES: Record<Mode, [string, string]> = {
  text: ['📖 Text', 'Read a story, then see what each part really means.'],
  voice: ['🎧 Voice', 'Listen to a narrator and talk back.'],
  video: ['🎬 Video', 'Watch an animated story, then explore the real architecture.'],
};

export function SessionPage() {
  const { id } = useParams();
  const { data, error } = useLoad<Session>(`/sessions/${id}/`);
  if (!data) return <main>{error ? <ErrorNote text={error} /> : <Loading />}</main>;
  return <Learn key={data.id} initial={data} />;
}

function Learn({ initial }: { initial: Session }) {
  const [s, setS] = useState(initial);
  const [mode, setMode] = useState<Mode>('text');
  const { busy, error, run } = useAction();
  // Remembers which mode is being created, so switching tabs does not mix up messages.
  const [target, setTarget] = useState<Mode>('text');
  const create = () => run(async () => {
    setTarget(mode);
    const lesson = await api.post<Session['lessons'][Mode]>(`/sessions/${s.id}/lessons/${mode}/`);
    setS((p) => ({ ...p, lessons: { ...p.lessons, [mode]: lesson } }));
  });
  const onMessages = (added: Message[]) => setS((p) => ({ ...p, messages: [...p.messages, ...added] }));
  const { text, voice, video } = s.lessons;
  return (
    <main>
      <h1>{s.title}</h1>
      <p className="muted">{s.characters.map((c) => `${c.emoji} ${c.name}`).join('  ·  ')}</p>
      {s.source_text && <details className="card"><summary>Original scanned text</summary><p>{s.source_text}</p></details>}
      <div className="tabs" role="group" aria-label="Learning mode">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} aria-pressed={m === mode} disabled={busy} className={m === mode ? 'tab on' : 'tab'}
            onClick={() => setMode(m)}>{MODES[m][0]}</button>
        ))}
      </div>
      {!s.lessons[mode] && (
        <Start title={MODES[mode][0]} text={MODES[mode][1]} busy={busy} error={target === mode ? error : ''} onStart={create} />
      )}
      {mode === 'text' && text && <TextView lesson={text} />}
      {mode === 'voice' && voice && <VoiceView session={s.id} lesson={voice} onMessages={onMessages} />}
      {mode === 'video' && video && (
        <>
          <VideoPlayer lesson={video} />
          <DiagramView session={s.id} diagrams={s.diagrams}
            onAdd={(d) => setS((p) => ({ ...p, diagrams: [...p.diagrams, d] }))} />
        </>
      )}
      {s.lessons[mode] && <AskPanel session={s.id} messages={s.messages} onMessages={onMessages} />}
    </main>
  );
}
