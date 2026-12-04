import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Mode, Progress, SessionSummary, Topic } from '../api/types';
import { ErrorNote } from '../components/ui';
import { Teacher } from '../features/video/Teacher';
import { useLoad } from '../lib/hooks';

const MODES: { mode: Mode; title: string; text: string; tone: string; art: ReactNode }[] = [
  {
    mode: 'text', title: 'Text Story', text: 'Read & learn', tone: 'blue',
    art: (
      <svg viewBox="0 0 64 64" aria-hidden>
        <path d="M6 16c9-4 18-4 26 2 8-6 17-6 26-2v34c-9-4-18-4-26 2-8-6-17-6-26-2z" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M32 18v34M12 24h13M12 31h13M12 38h10M39 24h13M39 31h13M39 38h10" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    mode: 'voice', title: 'Voice Story', text: 'Listen & learn', tone: 'violet',
    art: (
      <svg viewBox="0 0 64 64" aria-hidden>
        <rect x="23" y="6" width="18" height="32" rx="9" fill="#c4b5fd" stroke="#6d28d9" strokeWidth="2.5" />
        <path d="M15 30a17 17 0 0 0 34 0M32 47v9M22 57h20" fill="none" stroke="#6d28d9" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M28 16h8M28 23h8" stroke="#6d28d9" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    mode: 'video', title: 'Video Story', text: 'Watch & explore', tone: 'teal',
    art: (
      <svg viewBox="0 0 64 64" aria-hidden>
        <rect x="6" y="22" width="52" height="34" rx="6" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="2.5" />
        <path d="M8 22l46-12 3 9-46 12z" fill="#1e3a8a" />
        <path d="M18 18l6 8M32 14l6 8M45 11l5 7" stroke="#fff" strokeWidth="3" />
        <path d="M27 31v16l13-8z" fill="#2563eb" />
      </svg>
    ),
  },
  {
    mode: 'video', title: 'Interactive Mode', text: 'Quizzes & questions', tone: 'peach',
    art: (
      <svg viewBox="0 0 64 64" aria-hidden>
        <path d="M32 6l22 12v28L32 58 10 46V18z" fill="#c7d2fe" stroke="#4338ca" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M10 18l22 12 22-12M32 30v28" stroke="#4338ca" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
        <path d="M32 30L54 18v28L32 58z" fill="#818cf8" opacity=".7" />
        <circle cx="21" cy="30" r="3" fill="#4338ca" /><circle cx="43" cy="38" r="3" fill="#fff" />
      </svg>
    ),
  },
];

const NEXT: Mode[] = ['text', 'voice', 'video'];

function Ring({ value }: { value: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 128 128" role="img" aria-label={`Overall progress ${value}%`}>
      <defs>
        <linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset="1" stopColor="#7c3aed" /></linearGradient>
      </defs>
      <circle cx="64" cy="64" r={r} fill="none" stroke="#ede9fe" strokeWidth="12" />
      <circle cx="64" cy="64" r={r} fill="none" stroke="url(#ring-g)" strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${(c * value) / 100} ${c}`} transform="rotate(-90 64 64)" />
      <text x="64" y="72" textAnchor="middle" fontSize="26" fontWeight="800" fill="#1e1b4b">{value}%</text>
    </svg>
  );
}

/** The picture beside the headline: Maya thinking it through while Nova lights up the idea above an open book. */
export function HeroArt() {
  return (
    <div className="hero-art" aria-hidden>
      <span className="book-glow" />
      <span className="island i1" /><span className="island i2" /><span className="island i3" />
      <span className="float-card c1"><svg viewBox="0 0 24 24"><path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></svg></span>
      <span className="float-card c2"><svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" /></svg></span>
      <span className="float-card c3"><svg viewBox="0 0 24 24"><path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg></span>
      <div className="hero-maya"><Teacher role="mentor" pose="think" talking={false} name="Maya" /></div>
      <div className="hero-nova"><Teacher role="robot" pose="ask" talking={false} name="Nova" /></div>
      <svg className="hero-book" viewBox="0 0 320 110">
        <path d="M10 46c50-18 100-18 150 6 50-24 100-24 150-6v50c-50-16-100-16-150 6-50-22-100-22-150-6z" fill="#fff" stroke="#4338ca" strokeWidth="3" strokeLinejoin="round" />
        <path d="M160 52v50M30 52c40-10 80-8 115 6M30 66c40-10 80-8 115 6M175 58c35-14 75-16 115-6M175 72c35-14 75-16 115-6" stroke="#c7d2fe" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function DashboardPage() {
  const topics = useLoad<Topic[]>('/topics/?all=1');
  const sessions = useLoad<SessionSummary[]>('/sessions/');
  const progress = useLoad<Progress>(`/progress/?tz=${new Date().getTimezoneOffset()}`);
  const last = sessions.data?.[0];
  const done = last?.modes ?? [];
  const next = NEXT.find((m) => !done.includes(m)) ?? 'video';
  const p = progress.data;
  // Specific built-in topics such as Docker first, then broad areas such as DevOps.
  const builtIn = topics.data?.filter((t) => !t.custom) ?? [];
  const popular = [...builtIn.filter((t) => t.parent), ...builtIn.filter((t) => !t.parent)].slice(0, 6);
  return (
    <main className="dash">
      <section className="hero">
        <div className="hero-text">
          <h1>Turn complex concepts into <span className="grad">amazing experiences</span></h1>
          <p>Learn with imagination, understand with ease.</p>
          <Link className="button cta" to="/explore">Start learning <span aria-hidden>▶</span></Link>
        </div>
        <HeroArt />
      </section>

      <section className="panel modes">
        <div className="panel-head">
          <h2><span aria-hidden>✨</span> Choose your learning mode</h2>
          <Link to="/explore">All topics →</Link>
        </div>
        <div className="mode-grid">
          {MODES.map((m) => (
            <Link key={m.title} className={`mode-card ${m.tone}`} to={`/explore?mode=${m.mode}`}>
              <span className="mode-art">{m.art}</span>
              <span className="mode-words"><strong>{m.title}</strong><span>{m.text}</span></span>
              <span className="mode-go" aria-hidden>→</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="dash-row">
        <section className="panel">
          <div className="panel-head">
            <h2><span aria-hidden>🔥</span> Popular topics</h2>
            <Link to="/explore">View all →</Link>
          </div>
          <ErrorNote text={topics.error} />
          <div className="topic-mini">
            {popular.map((t) => (
              <Link key={t.id} to={`/topics/${t.id}`}><span aria-hidden>{t.emoji}</span>{t.title}</Link>
            ))}
          </div>
        </section>

        <section className="panel continue">
          <div className="panel-head">
            <h2><span aria-hidden>▶️</span> Continue learning</h2>
            {last && <Link className="button pill" to={`/sessions/${last.id}?mode=${next}`}>Resume →</Link>}
          </div>
          {last ? (
            <div className="continue-body">
              <span className="continue-art" aria-hidden>{topics.data?.find((t) => t.id === last.topic)?.emoji ?? '📘'}</span>
              <div>
                <strong>{last.title}</strong>
                <span className="muted">{done.length} of 3 lessons made · next: {next} lesson</span>
                <div className="bar" role="progressbar" aria-label="Lessons made" aria-valuemin={0} aria-valuemax={3} aria-valuenow={done.length}>
                  <span style={{ width: `${(done.length / 3) * 100}%` }} />
                </div>
              </div>
            </div>
          ) : sessions.data && (
            <p className="muted">Nothing started yet. <Link to="/explore">Pick a topic</Link> and your lesson will wait for you here.</p>
          )}
          <ErrorNote text={sessions.error} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2><span aria-hidden>📊</span> Your progress</h2>
            <Link to="/progress">View details →</Link>
          </div>
          <ErrorNote text={progress.error} />
          {p && (
            <div className="progress-body">
              <div className="ring-wrap"><Ring value={p.overall} /><span className="muted small">Lessons made</span></div>
              <ul className="stats">
                <li><span aria-hidden>🏆</span><strong>{p.topics_completed}</strong> topics completed</li>
                <li><span aria-hidden>🔥</span><strong>{p.streak} day{p.streak === 1 ? '' : 's'}</strong> learning streak</li>
                <li><span aria-hidden>⭐</span><strong>{p.points}</strong> points</li>
              </ul>
            </div>
          )}
        </section>
      </div>

      <p className="dash-foot"><span aria-hidden>✦</span> Explore. Learn. Grow — with Talevya <span aria-hidden>💜</span></p>
    </main>
  );
}
