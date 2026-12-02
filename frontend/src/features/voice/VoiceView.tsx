import { useEffect, useRef, useState } from 'react';
import { api, newId } from '../../api/client';
import type { Message, VoiceLesson } from '../../api/types';
import { Card, ErrorNote, Loading } from '../../components/ui';
import { canListen, canSpeak, listen, parseCommand, speak, stopSpeaking } from '../../lib/speech';
import { NarratorSettings } from './NarratorSettings';

type Kind = 'question' | 'answer';
type Phase = 'idle' | 'telling' | 'listening' | 'thinking' | 'replying';
const NO_VOICE = 'Your browser could not play the voice. You can read the text instead.';

export function VoiceView({ session, lesson, onMessages }: {
  session: number; lesson: VoiceLesson; onMessages: (added: Message[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [simple, setSimple] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [finished, setFinished] = useState(false);
  const [kind, setKind] = useState<Kind>('question');
  const [text, setText] = useState('');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [handsFree, setHandsFree] = useState(false);
  // Callbacks from speech arrive later, so they read these instead of an old render's state.
  const handsFreeNow = useRef(false);
  const sentence = useRef(0);
  const done = useRef(false);
  const turn = useRef(0);
  const mic = useRef<ReturnType<typeof listen> | null>(null);
  const segment = lesson.segments[index];
  const last = lesson.segments.length - 1;

  useEffect(() => () => {
    turn.current++;
    stopSpeaking();
    mic.current?.cancel();
  }, []);

  /** Ends whatever is happening. Late results from an earlier turn are then ignored. */
  function begin(next: Phase) {
    stopSpeaking();
    mic.current?.cancel();
    mic.current = null;
    setNote('');
    setPhase(next);
    return ++turn.current;
  }
  const silent = () => {
    setPhase('idle');
    setNote(NO_VOICE);
  };

  function tell(i: number, simpler: boolean, from: number) {
    begin('telling');
    sentence.current = from;
    const s = lesson.segments[i];
    speak(simpler ? s.simpler : s.narration, {
      from,
      onSentence: (n) => { sentence.current = n; },
      onEnd: () => {
        sentence.current = 0;
        checkpoint(i, simpler);
      },
      onError: silent,
    });
  }

  function checkpoint(i: number, simpler: boolean) {
    begin('telling');
    done.current = true;
    setFinished(true);
    setKind('answer');
    speak(lesson.segments[i].checkpoint_question, {
      onEnd: () => {
        if (handsFreeNow.current && canListen()) hear(i, simpler, 'answer');
        else setPhase('idle');
      },
      onError: silent,
    });
  }

  function move(i: number, simpler: boolean) {
    if (i < 0 || i > last) return void begin('idle');
    begin('idle');
    sentence.current = 0;
    done.current = false;
    setIndex(i);
    setSimple(simpler);
    setFinished(false);
    setKind('question');
    setReply('');
    if (canSpeak()) tell(i, simpler, 0);
  }

  function hear(i: number, simpler: boolean, as: Kind) {
    begin('listening');
    setHeard('');
    mic.current = listen({
      onInterim: setHeard,
      onText: (said) => {
        const command = parseCommand(said);
        if (command === 'next') move(i + 1, false);
        else if (command === 'back') move(i - 1, false);
        else if (command === 'repeat') move(i, simpler);
        else if (command === 'simpler') move(i, true);
        else if (command === 'play') tell(i, simpler, sentence.current);
        else if (command === 'pause') begin('idle');
        else respond(i, simpler, as, said);
      },
      onError: (message) => {
        setPhase('idle');
        setNote(message);
      },
      onEnd: () => setPhase((p) => (p === 'listening' ? 'idle' : p)),
    });
  }

  async function respond(i: number, simpler: boolean, as: Kind, message: string) {
    const mine = begin('thinking');
    setText(message);
    const s = lesson.segments[i];
    try {
      const m = await api.post<Message>(`/sessions/${session}/ask/`, {
        request_id: newId(), message, kind: as,
        reference: (as === 'answer' ? s.checkpoint_question : s.narration).slice(0, 2000),
      });
      onMessages([{ id: -m.id, role: 'learner', text: message }, m]);
      if (mine !== turn.current) return;
      setReply(m.text);
      setText('');
      if (!canSpeak()) return setPhase('idle');
      setPhase('replying');
      speak(m.text, { onEnd: () => carryOn(i, simpler, as), onError: silent });
    } catch (e) {
      if (mine !== turn.current) return;
      setPhase('idle');
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  /** In hands-free mode the story goes on by itself after a reply. */
  function carryOn(i: number, simpler: boolean, as: Kind) {
    if (!handsFreeNow.current) setPhase('idle');
    else if (as === 'answer') {
      if (i < last) move(i + 1, false);
      else setPhase('idle');
    } else if (done.current) checkpoint(i, simpler);
    else tell(i, simpler, sentence.current);
  }

  const talking = phase === 'telling' || phase === 'replying';
  const thinking = phase === 'thinking';
  return (
    <>
      <section className="card story">
        <p className="muted">Part {index + 1} of {lesson.segments.length}</p>
        <h2>{lesson.title}</h2>
        <p className="narration">{simple ? segment.simpler : segment.narration}</p>
        {!canSpeak() && <p className="muted">This browser has no voice. Read along and type your answers.</p>}
        <div className="row">
          {canSpeak() && (talking
            ? <button onClick={() => begin('idle')}>⏸ Pause</button>
            : <button disabled={thinking} onClick={() => tell(index, simple, sentence.current)}>▶ Play</button>)}
          <button className="ghost" disabled={thinking} onClick={() => move(index, simple)}>↻ Repeat</button>
          <button className="ghost" disabled={thinking} onClick={() => move(index, true)}>Simpler</button>
          <button className="ghost" disabled={thinking || !index} onClick={() => move(index - 1, false)}>Back</button>
          <button className="ghost" disabled={thinking || index === last} onClick={() => move(index + 1, false)}>Next</button>
        </div>
        {canSpeak() && <NarratorSettings onChange={() => begin('idle')} />}
      </section>
      <Card title="Talk with the narrator">
        {(finished || !canSpeak()) && <p><strong>Your turn:</strong> {segment.checkpoint_question}</p>}
        <div className="row" role="radiogroup" aria-label="What are you saying?">
          <label><input type="radio" checked={kind === 'question'} onChange={() => setKind('question')} /> I have a question</label>
          <label><input type="radio" checked={kind === 'answer'} onChange={() => setKind('answer')} /> I am answering</label>
        </div>
        {canListen() ? (
          <>
            {phase === 'listening' ? (
              <div className="row">
                <button onClick={() => mic.current?.finish()}>Done speaking</button>
                <button className="ghost" onClick={() => begin('idle')}>Cancel</button>
              </div>
            ) : <button disabled={thinking} onClick={() => hear(index, simple, kind)}>🎤 Speak</button>}
            {phase === 'listening' && <p className="heard" aria-live="polite">{heard || 'Listening…'}</p>}
            {canSpeak() && (
              <label className="check">
                <input type="checkbox" checked={handsFree} onChange={(e) => {
                  handsFreeNow.current = e.target.checked;
                  setHandsFree(e.target.checked);
                }} /> Hands-free: listen after each question, then continue the story
              </label>
            )}
            <p className="muted small">You can also say: next, back, repeat, simpler, continue or stop.</p>
          </>
        ) : <p className="muted">Voice input is not available in this browser. Type below, or use Chrome or Edge.</p>}
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) respond(index, simple, kind, text); }}>
          <input aria-label="Type instead" placeholder="Or type here" maxLength={1500} value={text}
            onChange={(e) => setText(e.target.value)} />
          <button disabled={thinking || phase === 'listening' || !text.trim()}>Send</button>
        </form>
        {thinking && <Loading text="The narrator is thinking…" />}
        <ErrorNote text={note} />
        {reply && <p className="msg teacher" aria-live="polite">{reply}</p>}
        {canListen() && <p className="muted small">Your browser's maker may process your speech on its servers.</p>}
      </Card>
      {index === last && <Card title="The real explanation"><p>{lesson.technical_summary}</p></Card>}
    </>
  );
}
