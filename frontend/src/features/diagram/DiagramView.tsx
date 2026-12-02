import { Background, Controls, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo, useState } from 'react';
import { api, newId } from '../../api/client';
import type { Diagram } from '../../api/types';
import { Card, ErrorNote, Loading } from '../../components/ui';
import { useAction } from '../../lib/hooks';
import { toFlow } from './layout';

export function DiagramView({ session, diagrams, onAdd }: {
  session: number; diagrams: Diagram[]; onAdd: (d: Diagram) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [node, setNode] = useState('');
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const shown = diagrams.find((d) => d.version === picked) ?? diagrams.at(-1);
  const flow = useMemo(() => shown && toFlow(shown.content), [shown]);

  if (!shown || !flow) {
    return (
      <Card title="Real architecture diagram">
        <p>See how this works in a practical system.</p>
        {busy ? <Loading text="Drawing the architecture…" />
          : <button onClick={() => run(async () => onAdd(await api.post<Diagram>(`/sessions/${session}/diagram/`)))}>Draw the diagram</button>}
        <ErrorNote text={error} />
      </Card>
    );
  }
  const revise = () => run(async () => {
    onAdd(await api.post<Diagram>(`/sessions/${session}/diagram/revise/`, {
      request_id: newId(), request: text, version: shown.version,
    }));
    setText('');
    setNode('');
    setPicked(null);
  });
  const detail = shown.content.nodes.find((n) => n.id === node);
  return (
    <Card title={shown.content.title}>
      <p>{shown.content.summary}</p>
      {diagrams.length > 1 && (
        <label>Version{' '}
          <select value={shown.version} onChange={(e) => { setPicked(Number(e.target.value)); setNode(''); }}>
            {diagrams.map((d) => (
              <option key={d.version} value={d.version}>{d.version}. {d.request.slice(0, 50) || 'Original'}</option>
            ))}
          </select>
        </label>
      )}
      <div className="flow">
        <ReactFlow key={shown.version} nodes={flow.nodes} edges={flow.edges} fitView nodesDraggable={false}
          nodesConnectable={false} preventScrolling={false} onNodeClick={(_, n) => setNode(n.id)}>
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <p className="detail" aria-live="polite">
        {detail ? <><strong>{detail.label}:</strong> {detail.explanation}</> : 'Select a box to see what it does.'}
      </p>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) revise(); }}>
        <label htmlFor="revise">Change the diagram or ask for another version</label>
        <textarea id="revise" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="For example: add a load balancer" />
        {busy ? <Loading text="Updating the diagram…" /> : <button disabled={!text.trim()}>Update diagram</button>}
        <ErrorNote text={error} />
      </form>
    </Card>
  );
}
