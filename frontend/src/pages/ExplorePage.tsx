import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { asMode, type Mode, type Topic } from '../api/types';
import { ErrorNote, Loading } from '../components/ui';
import { useAction, useLoad } from '../lib/hooks';

const NAMES: Record<Mode, string> = { text: 'text story', voice: 'voice story', video: 'video story' };

export function ExplorePage() {
  const { data, error } = useLoad<Topic[]>('/topics/');
  const [params] = useSearchParams();
  const mode = asMode(params.get('mode'));
  const [title, setTitle] = useState('');
  const action = useAction();
  const go = useNavigate();
  const suffix = mode ? `?mode=${mode}` : '';
  return (
    <main>
      <h1>What do you want to understand?</h1>
      {mode && <p className="muted">Pick a topic for your {NAMES[mode]}.</p>}
      <form className="row big" onSubmit={(e) => {
        e.preventDefault();
        action.run(async () => go(`/topics/${(await api.post<Topic>('/topics/', { title })).id}${suffix}`));
      }}>
        <input aria-label="Topic" placeholder="Type any topic, such as Kubernetes" maxLength={120} value={title}
          onChange={(e) => setTitle(e.target.value)} />
        <button disabled={action.busy || !title.trim()}>Learn</button>
      </form>
      <ErrorNote text={action.error || error} />
      <p><Link className="button ghost" to="/scan">📷 Scan a book page</Link></p>
      <h2>Topics</h2>
      {data ? <div className="grid">{data.map((t) => <TopicCard key={t.id} topic={t} mode={mode} />)}</div> : !error && <Loading />}
    </main>
  );
}

export function TopicCard({ topic, mode }: { topic: Topic; mode?: Mode }) {
  return (
    <Link className="card tile" to={`/topics/${topic.id}${mode ? `?mode=${mode}` : ''}`}>
      <span className="tile-emoji" aria-hidden>{topic.emoji}</span>
      <strong>{topic.title}</strong>
      {topic.optional && <span className="muted small">Optional</span>}
      <span className="muted">{topic.description}</span>
    </Link>
  );
}
