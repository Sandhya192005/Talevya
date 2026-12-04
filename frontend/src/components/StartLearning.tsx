import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import type { SessionSummary } from '../api/types';
import { useAction } from '../lib/hooks';
import { CharacterPicker } from './CharacterPicker';
import { Card, ErrorNote } from './ui';

export function StartLearning({ source, before }: {
  source: { topic: number } | { scan: number }; before?: () => Promise<unknown>;
}) {
  const [cast, setCast] = useState<number[]>([]);
  const { busy, error, run } = useAction();
  const go = useNavigate();
  const start = () => run(async () => {
    await before?.();
    const s = await api.post<SessionSummary>('/sessions/', { ...source, characters: cast });
    go(`/sessions/${s.id}`);
  });
  return (
    <Card title="Choose your guides">
      <CharacterPicker value={cast} onChange={setCast} />
      <ErrorNote text={error} />
      <button disabled={busy || !cast.length} onClick={start}>Start learning</button>
    </Card>
  );
}
