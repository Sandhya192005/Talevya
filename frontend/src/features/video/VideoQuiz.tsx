import { useState, type CSSProperties } from 'react';
import type { Check } from '../../api/types';

const verdict = (percent: number) =>
  percent >= 90 ? ['Excellent!', 'You have really understood this topic.']
    : percent >= 70 ? ['Great work!', 'You understood the main ideas. Review the ones you missed below.']
      : percent >= 50 ? ['Good effort.', 'You have the basics. Watch the video again to fill the gaps.']
        : ['Keep going.', 'Watch the video again, then retake the quiz. You will see a big difference.'];

/** The quiz after the video: one question at a time, feedback after each answer, then the marks. */
export function VideoQuiz({ questions }: { questions: Check[] }) {
  const [picks, setPicks] = useState<number[]>([]);
  const [shown, setShown] = useState(0);
  const total = questions.length;
  const done = shown >= total;
  const score = picks.filter((p, i) => p === questions[i].answer).length;
  const restart = () => { setPicks([]); setShown(0); };

  if (done) {
    const percent = Math.round((score / total) * 100);
    const [title, text] = verdict(percent);
    return (
      <section className="card quiz" aria-label="Quiz results">
        <span className="x-kind">Quiz results</span>
        <div className="quiz-score">
          <div className={percent >= 70 ? 'quiz-ring pass' : 'quiz-ring'} style={{ '--p': `${percent}%` } as CSSProperties}>
            <span><strong>{score}/{total}</strong><small>{percent}%</small></span>
          </div>
          <div>
            <h3>{title}</h3>
            <p>You scored <strong>{score} out of {total}</strong> marks. {text}</p>
            <button onClick={restart}>Retake the quiz</button>
          </div>
        </div>
        <ol className="quiz-review">
          {questions.map((q, i) => {
            const right = picks[i] === q.answer;
            return (
              <li key={i} className={right ? 'right' : 'wrong'}>
                <p><span aria-hidden>{right ? '✓' : '✗'}</span> <strong>{q.question}</strong></p>
                {!right && <p>Your answer: {q.options[picks[i]]}</p>}
                <p>Correct answer: {q.options[q.answer]}. <span className="muted">{q.explain}</span></p>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  const q = questions[shown];
  const picked = picks[shown];
  const answered = picked !== undefined;
  return (
    <section className="card quiz" aria-label="Quiz">
      <div className="quiz-top">
        <span className="x-kind">Quiz · Question {shown + 1} of {total}</span>
        <span className="muted">Score {score}/{total}</span>
      </div>
      <div className="quiz-bar" aria-hidden><span style={{ width: `${(shown / total) * 100}%` }} /></div>
      <h3>{q.question}</h3>
      <div className="x-options">
        {q.options.map((o, i) => (
          <button key={i} disabled={answered}
            className={!answered ? 'x-option' : i === q.answer ? 'x-option right' : i === picked ? 'x-option wrong' : 'x-option'}
            onClick={() => setPicks((p) => { const n = [...p]; n[shown] = i; return n; })}>{o}</button>
        ))}
      </div>
      {answered && (
        <>
          <p className="x-feedback" aria-live="polite">
            <strong>{picked === q.answer ? 'Correct!' : 'Not quite.'}</strong> {q.explain}
          </p>
          <button onClick={() => setShown(shown + 1)}>{shown + 1 < total ? 'Next question' : 'See my marks'}</button>
        </>
      )}
    </section>
  );
}
