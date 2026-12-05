import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Mode, Progress, SessionSummary, Topic } from '../api/types';
import { NavIcon, Search } from '../components/Shell';
import { ErrorNote } from '../components/ui';
import { Teacher } from '../features/video/Teacher';
import { useLoad } from '../lib/hooks';

const MODES: { mode: Mode; title: string; text: string; tone: string; art: ReactNode }[] = [
  {
    mode: 'text', title: 'Text Story', text: 'Read a story, then see what each part really means.', tone: 'blue',
    art: (
      <svg viewBox="0 0 48 48" aria-hidden>
        <rect x="9" y="6" width="30" height="36" rx="5" fill="#dbeafe" stroke="#2563eb" strokeWidth="2.5" />
        <path d="M16 16h16M16 23h16M16 30h10" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    mode: 'voice', title: 'Voice Story', text: 'Listen, ask questions out loud and answer checkpoints.', tone: 'violet',
    art: (
      <svg viewBox="0 0 48 48" aria-hidden>
        <rect x="17" y="5" width="14" height="24" rx="7" fill="#fef3c7" stroke="#b45309" strokeWidth="2.5" />
        <path d="M11 22a13 13 0 0 0 26 0M24 35v7M17 42h14" fill="none" stroke="#b45309" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    mode: 'video', title: 'Video Story', text: 'Watch an animated explanation with quick quizzes.', tone: 'teal',
    art: (
      <svg viewBox="0 0 48 48" aria-hidden>
        <rect x="5" y="10" width="38" height="28" rx="6" fill="#ccfbf1" stroke="#0f766e" strokeWidth="2.5" />
        <path d="M20 18v12l10-6z" fill="#0f766e" />
      </svg>
    ),
  },
];

const NEXT: Mode[] = ['text', 'voice', 'video'];

/** A real lesson, shown the way Talevya presents it: story on top, technical meaning beside each part. */
export function LessonPreview() {
  return (
    <div className="lesson-preview" aria-label="Example lesson: Docker as a story" role="img">
      <div className="lp-top">
        <span className="lp-dots" aria-hidden><i /><i /><i /></span>
        <span>Docker · Text story</span>
      </div>
      <div className="lp-body">
        <p className="lp-kicker">The story</p>
        <p className="lp-story">A busy harbour packs every cargo into identical sealed containers, so any ship and any crane can move them the same way.</p>
        <p className="lp-kicker">What it really means</p>
        <dl className="lp-map">
          <div><dt>Sealed container</dt><dd>Docker container</dd></div>
          <div><dt>Packing list</dt><dd>Dockerfile</dd></div>
          <div><dt>Harbour crane</dt><dd>Docker Engine</dd></div>
        </dl>
        <div className="lp-modes"><span className="on">Text ✓</span><span>Voice</span><span>Video</span></div>
      </div>
      <div className="lp-quiz" aria-hidden>
        <strong>Quick check</strong>
        <span>What does the packing list describe?</span>
      </div>
    </div>
  );
}

/** Maya points the learner to an example lesson while Nova stands on its corner. */
export function HeroStage() {
  return (
    <div className="hero-stage">
      <div className="stage-card"><LessonPreview /></div>
      <div className="stage-person maya" aria-hidden><Teacher role="mentor" pose="point" talking={false} name="Maya" /></div>
      <div className="stage-person nova" aria-hidden><Teacher role="robot" pose="cheer" talking={false} name="Nova" /></div>
    </div>
  );
}

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

export function DashboardPage() {
  const topics = useLoad<Topic[]>('/topics/?all=1');
  const sessions = useLoad<SessionSummary[]>('/sessions/');
  const progress = useLoad<Progress>(`/progress/?tz=${new Date().getTimezoneOffset()}`);
  const p = progress.data;
  const recent = sessions.data?.slice(0, 3) ?? [];
  const thisWeek = p?.week ? p.week.reduce((s, d) => s + d.lessons, 0) : p?.lessons ?? 0;
  // Specific built-in topics such as Docker first, then broad areas such as DevOps.
  const builtIn = topics.data?.filter((t) => !t.custom) ?? [];
  const popular = [...builtIn.filter((t) => t.parent), ...builtIn.filter((t) => !t.parent)].slice(0, 6);
  const emoji = (id: number | null) => topics.data?.find((t) => t.id === id)?.emoji ?? '📘';
  return (
    <main className="dash">
      <section className="home-hero">
        <div className="home-hero-text">
          <h1>Turn complex concepts into <span className="hl">stories you understand</span></h1>
          <p>Pick any technology or scan a book page. Talevya explains it as a story, then maps every part to the real thing.</p>
          <Search big placeholder='Try "DevOps", "Kubernetes" or scan a book page…'>
            <span className="search-tools">
              <Link to="/scan" aria-label="Upload a book page" title="Upload a book page"><NavIcon name="scan" size={20} /></Link>
              <Link to="/scan?camera=1" aria-label="Scan with camera" title="Scan with camera"><NavIcon name="camera" size={20} /></Link>
            </span>
          </Search>
        </div>
        <HeroStage />
      </section>

      <section className="panel modes">
        <div className="panel-head">
          <h2>Choose your learning mode</h2>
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
            <h2>Popular topics</h2>
            <Link to="/explore">View all →</Link>
          </div>
          <ErrorNote text={topics.error} />
          <div className="topic-pills">
            {popular.map((t) => (
              <Link key={t.id} to={`/topics/${t.id}`}><span aria-hidden>{t.emoji}</span>{t.title}</Link>
            ))}
          </div>
        </section>

        <section className="panel scan-card">
          <h2>Scan &amp; learn</h2>
          <div className="scan-body">
            <svg className="scan-art" viewBox="0 0 120 120" aria-hidden>
              <rect x="22" y="12" width="76" height="96" rx="8" fill="#fff" stroke="#cbd5e1" strokeWidth="3" />
              <path d="M36 34h48M36 46h48M36 58h36M36 70h48M36 82h28" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
              <path d="M12 30V16a4 4 0 0 1 4-4h14M90 12h14a4 4 0 0 1 4 4v14M108 90v14a4 4 0 0 1-4 4H90M30 108H16a4 4 0 0 1-4-4V90" stroke="#0f766e" strokeWidth="4" fill="none" strokeLinecap="round" />
              <rect className="scan-line" x="16" y="56" width="88" height="4" rx="2" fill="#14b8a6" />
            </svg>
            <div>
              <p>Photograph a page from any book. Talevya reads it, finds the main ideas and turns them into a lesson.</p>
              <Link className="pill-button scan-go" to="/scan">Scan a page →</Link>
            </div>
          </div>
        </section>

        <section className="panel journey">
          <div className="panel-head">
            <h2>Your learning journey</h2>
            <Link to="/progress">Details →</Link>
          </div>
          <ErrorNote text={progress.error || sessions.error} />
          {p && (
            <div className="journey-sum">
              <strong>{thisWeek} lesson{thisWeek === 1 ? '' : 's'} this week</strong>
              <span className="muted small">{p.topics_completed} topics completed · {p.streak}-day streak · {p.points} points</span>
              <div className="bar" role="progressbar" aria-label={`Overall progress ${p.overall}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.overall}>
                <span style={{ width: `${p.overall}%` }} />
              </div>
            </div>
          )}
          <h3 className="journey-h">Recent activity</h3>
          {recent.length ? (
            <ul className="activity">
              {recent.map((s) => {
                const done = s.modes ?? [];
                const next = NEXT.find((m) => !done.includes(m));
                return (
                  <li key={s.id}>
                    <span className="activity-icon" aria-hidden>{emoji(s.topic)}</span>
                    <span className="activity-words">
                      <strong>{s.title}</strong>
                      <span className="muted small">{done.length} of 3 lessons · {ago(s.created_at)}</span>
                    </span>
                    {next
                      ? <Link to={`/sessions/${s.id}?mode=${next}`} aria-label={`Resume ${s.title}`}>Resume</Link>
                      : <span className="done-tag">Done ✓</span>}
                  </li>
                );
              })}
            </ul>
          ) : sessions.data && <p className="muted small">Nothing yet. Pick a topic above to start.</p>}
        </section>
      </div>
    </main>
  );
}
