import type { Character, TextLesson } from '../../api/types';
import { GuideAvatar } from '../../components/Guide';
import { Card } from '../../components/ui';

/** Lessons saved before the explainer style have a story instead of a definition. */
const isExplainer = (lesson: TextLesson) => typeof lesson.definition === 'string' && Array.isArray(lesson.steps);

export function TextView({ lesson, guides = [] }: { lesson: TextLesson; guides?: Character[] }) {
  if (!isExplainer(lesson)) {
    return (
      <section className="card">
        <h2>{lesson.title}</h2>
        <p>This lesson was made in an earlier style. Start a new session on this topic to get the new explainer.</p>
      </section>
    );
  }
  const roleOf = (name: string) => guides.find((g) => g.name === name)?.kind;
  const parts = lesson.formula.slice(0, -1);
  const result = lesson.formula[lesson.formula.length - 1];
  return (
    <>
      <section className="card lead">
        <p className="eyebrow">Explainer</p>
        <h2>{lesson.title}</h2>
        <p className="hook">{lesson.hook}</p>
        <p>{lesson.definition}</p>
        <p className="formula" aria-label={`${parts.join(' plus ')} equals ${result}`}>
          {parts.map((p, i) => <span key={i}>{i > 0 && <b aria-hidden>+</b>}<span className="part">{p}</span></span>)}
          <b aria-hidden>=</b><span className="result">{result}</span>
        </p>
      </section>
      <Card title={`Think of it like ${lesson.analogy.name.replace(/^an? /i, (a) => a.toLowerCase())}`}>
        <p>{lesson.analogy.explanation}</p>
        <div className="pairs">
          {lesson.analogy.pairs.map((p, i) => (
            <div key={i} className="pair"><span>{p.everyday}</span><b aria-hidden>→</b><strong>{p.technical}</strong></div>
          ))}
        </div>
      </Card>
      <div className="grid two">
        <section className="card ba-card before"><h2>Before</h2><ul>{lesson.before.map((b, i) => <li key={i}>{b}</li>)}</ul></section>
        <section className="card ba-card after"><h2>After</h2><ul>{lesson.after.map((a, i) => <li key={i}>{a}</li>)}</ul></section>
      </div>
      <Card title="How it works">
        <ol className="steps">
          {lesson.steps.map((s, i) => <li key={i}><strong>{s.title}</strong><span>{s.detail}</span></li>)}
        </ol>
      </Card>
      <Card title="On the job">
        <div className="dialogue">
          {lesson.scenario.map((line, i) => {
            const [name, ...rest] = line.split(':');
            const said = rest.length ? rest.join(':').trim() : line;
            const role = rest.length ? roleOf(name.trim()) : undefined;
            return (
              <p key={i} className="said">
                {role ? <GuideAvatar role={role} size={40} /> : null}
                <span>{rest.length ? <strong>{name.trim()}</strong> : null} {said}</span>
              </p>
            );
          })}
        </div>
      </Card>
      <div className="grid two">
        <Card title="Where it's used">
          <ul className="uses">{lesson.applications.map((a, i) => <li key={i}><strong>{a.title}.</strong> {a.detail}</li>)}</ul>
        </Card>
        <Card title="Key points"><ul>{lesson.key_points.map((p, i) => <li key={i}>{p}</li>)}</ul></Card>
      </div>
    </>
  );
}
