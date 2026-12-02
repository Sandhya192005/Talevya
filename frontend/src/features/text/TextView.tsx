import type { TextLesson } from '../../api/types';
import { Card } from '../../components/ui';

export function TextView({ lesson }: { lesson: TextLesson }) {
  return (
    <>
      <section className="card story">
        <h2>{lesson.title}</h2>
        {lesson.story.map((p, i) => <p key={i}>{p}</p>)}
      </section>
      <Card title="The real explanation">
        {lesson.technical_explanation.map((p, i) => <p key={i}>{p}</p>)}
      </Card>
      <Card title="What each part really means">
        <div className="scroll">
          <table>
            <thead><tr><th>In the story</th><th>In real life</th><th>Why</th></tr></thead>
            <tbody>
              {lesson.mapping.map((m, i) => (
                <tr key={i}><td>{m.element}</td><td><strong>{m.technical}</strong></td><td>{m.explanation}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid">
        <Card title="Key points"><ul>{lesson.key_points.map((p, i) => <li key={i}>{p}</li>)}</ul></Card>
        <Card title="Real-world examples"><ul>{lesson.real_world_examples.map((p, i) => <li key={i}>{p}</li>)}</ul></Card>
      </div>
    </>
  );
}
