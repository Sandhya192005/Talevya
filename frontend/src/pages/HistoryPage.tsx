import { Link } from 'react-router-dom';
import type { SessionSummary } from '../api/types';
import { GuideAvatar } from '../components/Guide';
import { ErrorNote, Loading } from '../components/ui';
import { useLoad } from '../lib/hooks';

export function HistoryPage() {
  const { data, error } = useLoad<SessionSummary[]>('/sessions/');
  return (
    <main>
      <h1>Your learning</h1>
      <ErrorNote text={error} />
      {!data && !error && <Loading />}
      {data?.length === 0 && <p>Nothing here yet. <Link to="/">Pick a topic</Link> to begin.</p>}
      <div className="grid">
        {data?.map((s) => (
          <Link key={s.id} className="card tile" to={`/sessions/${s.id}`}>
            <span className="tile-guides" aria-hidden>{s.characters.map((c) => <GuideAvatar key={c.id} role={c.kind} size={36} />)}</span>
            <strong>{s.title}</strong>
            <span className="muted">{s.scan ? 'Scanned page' : 'Topic'} · {new Date(s.created_at).toLocaleDateString()}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
