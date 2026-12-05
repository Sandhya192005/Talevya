import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { asMode, type Topic, type TopicDetail } from '../api/types';
import { StartLearning } from '../components/StartLearning';
import { ErrorNote, Loading } from '../components/ui';
import { useAction, useLoad } from '../lib/hooks';
import { TopicCard } from './ExplorePage';

export function TopicPage() {
  const { id } = useParams();
  return <TopicContent key={id} id={id!} />;
}

function TopicContent({ id }: { id: string }) {
  const { data, error, setData } = useLoad<TopicDetail>(`/topics/${id}/`);
  const action = useAction();
  const [params] = useSearchParams();
  const mode = asMode(params.get('mode'));
  if (!data) return <main>{error ? <ErrorNote text={error} /> : <Loading />}</main>;
  const suggest = () => action.run(async () =>
    setData({ ...data, subtopics: await api.post<Topic[]>(`/topics/${id}/subtopics/`) }));
  return (
    <main>
      {data.parent && <Link to={`/topics/${data.parent}`}>← {data.parent_title}</Link>}
      <h1><span aria-hidden>{data.emoji}</span> {data.title}</h1>
      <p>{data.description}</p>
      <StartLearning source={{ topic: data.id }} mode={mode} />
      <h2>Subtopics</h2>
      {data.subtopics.length > 0
        ? <div className="grid">{data.subtopics.map((t) => <TopicCard key={t.id} topic={t} mode={mode} />)}</div>
        : action.busy ? <Loading text="Finding subtopics…" />
          : data.can_suggest ? <button className="ghost" onClick={suggest}>Suggest subtopics</button>
            : <p className="muted">This topic is already specific.</p>}
      <ErrorNote text={action.error} />
    </main>
  );
}
