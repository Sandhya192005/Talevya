import { useEffect, useRef, useState } from 'react';
import { api, newId } from '../../api/client';
import type { Message, VoiceLesson } from '../../api/types';
import { Card, ErrorNote, Loading } from '../../components/ui';
import { useAction } from '../../lib/hooks';
import { canListen, canSpeak, listen, speak, stopSpeaking } from '../../lib/speech';

export function VoiceView({ session, lesson, onMessages }: {
  session: number; lesson: VoiceLesson; onMessages: (added: Message[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [simple, setSimple] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [listening, setListening] = useState(false);
  const [finished, setFinished] = useState(false);
  const [kind, setKind] = useState<'question' | 'answer'>('question');
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const sentence = useRef(0);
  const cancelListen = useRef<(() => void) | null>(null);
  const { busy, error, run } = useAction();
  const segment = lesson.segments[index];
  const last = index === lesson.segments.length - 1;

  useEffect(() => () => {
    stopSpeaking();
    cancelListen.current?.();
  }, []);

  const pause = () => {
    stopSpeaking();
    setPlaying(false);
  };
  const play = (i = index, simpler = simple, from = sentence.current) => {
    cancelListen.current?.();
    const s = lesson.segments[i];
    setNote('');
    setPlaying(true);
    speak(simpler ? s.simpler : s.narration, {
      from,
      onSentence: (n) => { sentence.current = n; },
      onEnd: () => {
        sentence.current = 0;
        setFinished(true);
        setKind('answer');
        const done = () => setPlaying(false);
        speak(s.checkpoint_question, { onEnd: done, onError: done });
      },
      onError: () => {
        setPlaying(false);
        setNote('Your browser could not play the voice. You can read the text instead.');
      },
    });
  };
  const move = (i: number, simpler = false) => {
    sentence.current = 0;
    setIndex(i);
    setSimple(simpler);
    setFinished(false);
    setKind('question');
    setReply('');
    if (canSpeak()) play(i, simpler, 0);
  };
  const send = (message: string) => run(async () => {
    const m = await api.post<Message>(`/sessions/${session}/ask/`, {
      request_id: newId(), message, kind,
      reference: kind === 'answer' ? segment.checkpoint_question : segment.narration.slice(0, 2000),
    });
    onMessages([{ id: -m.id, role: 'learner', text: message }, m]);
    setReply(m.text);
    setText('');
    if (canSpeak()) speak(m.text);
  });
  const talk = () => {
    pause();
    setNote('');
    setListening(true);
    cancelListen.current = listen(
      (t) => { setText(t); send(t); }, setNote, () => setListening(false),
    );
  };

  return (
    <>
      <section className="card story">
        <p className="muted">Part {index + 1} of {lesson.segments.length}</p>
        <h2>{lesson.title}</h2>
        <p className="narration">{simple ? segment.simpler : segment.narration}</p>
        {!canSpeak() && <p className="muted">This browser has no voice. Read along and type your answers.</p>}
        <div className="row">
          {canSpeak() && (playing
            ? <button onClick={pause}>⏸ Pause</button>
            : <button onClick={() => play()}>▶ Play</button>)}
          <button className="ghost" onClick={() => move(index, simple)}>↻ Repeat</button>
          <button className="ghost" onClick={() => move(index, true)}>Simpler</button>
          <button className="ghost" disabled={!index} onClick={() => move(index - 1)}>Back</button>
          <button className="ghost" disabled={last} onClick={() => move(index + 1)}>Next</button>
        </div>
      </section>
      <Card title="Talk with the narrator">
        {(finished || !canSpeak()) && <p><strong>Your turn:</strong> {segment.checkpoint_question}</p>}
        <div className="row" role="radiogroup" aria-label="What are you saying?">
          <label><input type="radio" checked={kind === 'question'} onChange={() => setKind('question')} /> I have a question</label>
          <label><input type="radio" checked={kind === 'answer'} onChange={() => setKind('answer')} /> I am answering</label>
        </div>
        {canListen() && (
          <button disabled={busy || listening} onClick={talk}>{listening ? 'Listening…' : '🎤 Speak'}</button>
        )}
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { pause(); send(text); } }}>
          <input aria-label="Type instead" placeholder="Or type here" maxLength={1500} value={text}
            onChange={(e) => setText(e.target.value)} />
          <button disabled={busy || !text.trim()}>Send</button>
        </form>
        {busy && <Loading text="The narrator is thinking…" />}
        <ErrorNote text={error || note} />
        {reply && <p className="msg teacher" aria-live="polite">{reply}</p>}
        {canListen() && <p className="muted small">Your browser's maker may process your speech on its servers.</p>}
      </Card>
      {last && <Card title="The real explanation"><p>{lesson.technical_summary}</p></Card>}
    </>
  );
}
