import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Mode, Profile, Progress, SessionSummary, Topic } from '../api/types';
import { ErrorNote, Loading } from '../components/ui';
import { useLoad } from '../lib/hooks';

const MODES: Mode[] = ['text', 'voice', 'video'];
type Day = NonNullable<Progress['week']>[number];

/** A half-circle meter for one percentage. */
export function Gauge({ value, label, tone = 'violet', size = 220 }: { value: number; label: string; tone?: 'violet' | 'blue'; size?: number }) {
  const id = useId();
  const v = Math.max(0, Math.min(100, value));
  const r = 80;
  const len = Math.PI * r;
  const arc = 'M20 100a80 80 0 0 1 160 0';
  const [a, b] = tone === 'blue' ? ['#7dd3fc', '#2563eb'] : ['#f0abfc', '#6d28d9'];
  return (
    <svg className="gauge" viewBox="0 0 200 116" width={size} role="img" aria-label={`${label}: ${v}%`}>
      <defs><linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor={b} /><stop offset="1" stopColor={a} /></linearGradient></defs>
      <path d={arc} fill="none" stroke={tone === 'blue' ? '#e0f2fe' : '#f3e8ff'} strokeWidth="18" strokeLinecap="round" />
      {v > 0 && <path d={arc} fill="none" stroke={`url(#${id})`} strokeWidth="18" strokeLinecap="round" strokeDasharray={`${(len * v) / 100} ${len}`} />}
      <text x="100" y="94" textAnchor="middle" className="gauge-num">{v}%</text>
    </svg>
  );
}

const weekday = (iso: string, style: 'short' | 'long' = 'short') =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, style === 'short' ? { weekday: 'short' } : { weekday: 'long', day: 'numeric', month: 'short' });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Lessons made plus questions asked, day by day, for the last seven days. */
function WeekChart({ week }: { week: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 340, H = 170, L = 26, R = 10, T = 12, B = 26;
  const totals = week.map((d) => d.lessons + d.questions);
  const top = Math.max(4, Math.ceil(Math.max(...totals) / 2) * 2);
  const x = (i: number) => L + (i * (W - L - R)) / (week.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const ticks = [0, top / 2, top];
  const line = totals.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  const h = hover === null ? null : week[hover];
  return (
    <div className="week-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Activity this week: ${totals.reduce((s, v) => s + v, 0)} in total`}
        onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="tick">{t}</text>
          </g>
        ))}
        {week.map((d, i) => <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" className="tick">{weekday(d.day)}</text>)}
        <path d={`${line}L${x(week.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} className="area" />
        <path d={line} className="line" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className="cross" />}
        {totals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 6 : 4.5} className="dot" />)}
        {week.map((d, i) => (
          <rect key={d.day} x={x(i) - (W - L - R) / 12} y={0} width={(W - L - R) / 6} height={H} fill="transparent"
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
            aria-label={`${weekday(d.day, 'long')}: ${plural(d.lessons, 'lesson')}, ${plural(d.questions, 'question')}`} />
        ))}
      </svg>
      {h && hover !== null && (
        <div className="chart-tip" role="status"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translate(${hover === 0 ? -15 : hover === week.length - 1 ? -85 : -50}%, -100%)` }}>
          <strong>{weekday(h.day, 'long')}</strong>
          <span>{plural(h.lessons, 'lesson')} made</span>
          <span>{plural(h.questions, 'question')} asked</span>
        </div>
      )}
      <table className="sr-only">
        <caption>Activity in the last seven days</caption>
        <thead><tr><th>Day</th><th>Lessons</th><th>Questions</th></tr></thead>
        <tbody>{week.map((d) => <tr key={d.day}><td>{weekday(d.day, 'long')}</td><td>{d.lessons}</td><td>{d.questions}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Built-in topics not started yet, the learner's interests first. */
function recommend(topics: Topic[], sessions: SessionSummary[], interests: string[]) {
  const started = new Set(sessions.map((s) => s.topic));
  const liked = new Set(interests.map((i) => i.toLowerCase()));
  const open = topics.filter((t) => !t.custom && !started.has(t.id));
  const score = (t: Topic) => (liked.has(t.title.toLowerCase()) ? 2 : 0) + (t.parent ? 1 : 0);
  return [...open].sort((a, b) => score(b) - score(a)).slice(0, 4);
}

const ART = ['blue', 'violet', 'teal', 'peach'];

export function ProgressPage() {
  const progress = useLoad<Progress>(`/progress/?tz=${new Date().getTimezoneOffset()}`);
  const sessions = useLoad<SessionSummary[]>('/sessions/');
  const topics = useLoad<Topic[]>('/topics/?all=1');
  const profile = useLoad<Profile>('/auth/profile/');
  const p = progress.data;
  const all = sessions.data ?? [];
  const active = all.filter((s) => (s.modes?.length ?? 0) < 3).slice(0, 4);
  const finished = all.filter((s) => (s.modes?.length ?? 0) === 3);
  const picks = topics.data && sessions.data ? recommend(topics.data, sessions.data, profile.data?.interests ?? []) : [];
  const emoji = (id: number | null) => topics.data?.find((t) => t.id === id)?.emoji ?? '📘';
  const weekTotal = p?.week?.reduce((s, d) => s + d.lessons + d.questions, 0) ?? 0;

  return (
    <main className="progress-page">
      <div className="edit-head"><h1>My progress</h1></div>
      <ErrorNote text={progress.error || sessions.error} />
      {!p && !progress.error && <Loading />}

      {p && (
        <section className="panel overview">
          <div className="overview-text">
            <h2>Progress overview</h2>
            <p className="muted">How much of each topic you have learned, across text, voice and video.</p>
            <ul className="overview-facts">
              <li><strong>{p.lessons}</strong> lessons made</li>
              <li><strong>{p.topics_completed}</strong> of {p.topics_started} topics completed</li>
              <li><strong>{p.streak}</strong> day streak</li>
              <li><strong>{p.points}</strong> points</li>
            </ul>
          </div>
          <div className="overview-gauge">
            <Gauge value={p.overall} label="Overall progress" />
            <p className="muted small">Lessons made in the topics you started</p>
          </div>
          <div className="overview-week">
            <div className="panel-head"><h2>Weekly report</h2><span className="week-total">{plural(weekTotal, 'activity').replace('activitys', 'activities')}</span></div>
            {p.week && <WeekChart week={p.week} />}
          </div>
        </section>
      )}

      <section className="block">
        <div className="panel-head"><h2>Your active goals</h2>{profile.data?.goal && <span className="goal-pill">🎯 {profile.data.goal}</span>}</div>
        {sessions.data && !active.length && (
          <p className="panel muted">{finished.length ? 'Every topic you started is complete. Pick a new one below.' : 'No goals yet. Start a topic and it shows up here.'}</p>
        )}
        <div className="goal-grid">
          {active.map((s, i) => {
            const done = s.modes ?? [];
            const next = MODES.find((m) => !done.includes(m))!;
            return (
              <article key={s.id} className="panel goal-card">
                <div className="goal-text">
                  <span className="goal-tag">Goal {String.fromCharCode(65 + i)}</span>
                  <h3>Finish <span className="grad">{s.title}</span></h3>
                  <p className="muted small">{done.length} of 3 lessons · next: {next}</p>
                  <span className="mode-badges">
                    {MODES.map((m) => <span key={m} className={done.includes(m) ? 'badge done' : 'badge'}>{done.includes(m) ? '✓ ' : ''}{m}</span>)}
                  </span>
                  <Link className="pill-button goal-go" to={`/sessions/${s.id}?mode=${next}`}>Continue</Link>
                </div>
                <Gauge value={Math.round((100 * done.length) / 3)} label={`${s.title} progress`} tone="blue" size={170} />
              </article>
            );
          })}
        </div>
      </section>

      {picks.length > 0 && (
        <section className="block">
          <div className="panel-head"><h2>Recommended for you</h2><Link to="/explore">All topics →</Link></div>
          <div className="rec-grid">
            {picks.map((t, i) => (
              <article key={t.id} className="panel rec-card">
                <div className="rec-text">
                  <h3>{t.title}</h3>
                  <p className="muted small">{t.description}</p>
                  <Link className="pill-button rec-go" to={`/topics/${t.id}`}>Start module</Link>
                </div>
                <div className={`rec-art ${ART[i % ART.length]}`} aria-hidden><span>{t.emoji}</span></div>
              </article>
            ))}
          </div>
        </section>
      )}

      {finished.length > 0 && (
        <section className="block">
          <h2>Completed topics</h2>
          <div className="chips">{finished.map((s) => <Link key={s.id} className="chip on" to={`/sessions/${s.id}`}>{emoji(s.topic)} {s.title} ✓</Link>)}</div>
        </section>
      )}
    </main>
  );
}
