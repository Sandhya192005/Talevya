import { useState } from 'react';
import { api, newId } from '../api/client';
import type { Message } from '../api/types';
import { useAction } from '../lib/hooks';
import { Card, ErrorNote, Loading } from './ui';

export function AskPanel({ session, messages, onMessages }: {
  session: number; messages: Message[]; onMessages: (added: Message[]) => void;
}) {
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const send = (simplify: boolean) => run(async () => {
    const reply = simplify
      ? await api.post<Message>(`/sessions/${session}/simplify/`, { request_id: newId(), text })
      : await api.post<Message>(`/sessions/${session}/ask/`, { request_id: newId(), message: text });
    onMessages([{ id: -reply.id, role: 'learner', text: simplify ? `Explain this more simply: ${text}` : text }, reply]);
    setText('');
  });
  return (
    <Card title="Ask a question">
      <div className="chat" aria-live="polite">
        {messages.map((m) => <p key={m.id} className={`msg ${m.role}`}>{m.text}</p>)}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(false); }}>
        <label htmlFor="ask">Your question, or a part you found difficult</label>
        <textarea id="ask" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} />
        <ErrorNote text={error} />
        {busy ? <Loading text="Thinking…" /> : (
          <div className="row">
            <button disabled={!text.trim()}>Ask</button>
            <button type="button" className="ghost" disabled={!text.trim()} onClick={() => send(true)}>
              Explain this more simply
            </button>
          </div>
        )}
      </form>
    </Card>
  );
}
