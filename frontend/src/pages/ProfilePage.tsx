import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { Level, Mode, Profile, Progress, SessionSummary, Topic, User } from '../api/types';
import { ErrorNote, Loading } from '../components/ui';
import { useAction, useLoad } from '../lib/hooks';

const LEVELS: { id: Level; name: string; text: string }[] = [
  { id: 'beginner', name: 'Beginner', text: 'New to this. Keep it simple.' },
  { id: 'intermediate', name: 'Intermediate', text: 'I know the basics.' },
  { id: 'advanced', name: 'Advanced', text: 'Show me the details.' },
];
const MAX_INTERESTS = 12;

const joinedOn = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export function ProfilePage({ onUser }: { onUser: (u: Partial<User>) => void }) {
  const { data, error, setData } = useLoad<Profile>('/auth/profile/');
  if (!data) return <main className="profile">{error ? <ErrorNote text={error} /> : <Loading />}</main>;
  return <ProfileView key={data.email} profile={data} onSaved={(p) => { setData(p); onUser({ name: p.name, color: p.color }); }} />;
}

const MODES: Mode[] = ['text', 'voice', 'video'];

/** Badges earned from what the learner really did. */
function badges(p: Progress | undefined) {
  const list = [
    { icon: '🌱', name: 'First lesson', got: (p?.lessons ?? 0) >= 1 },
    { icon: '🙋', name: 'Curious mind', got: (p?.questions ?? 0) >= 1 },
    { icon: '🔥', name: '3-day streak', got: (p?.streak ?? 0) >= 3 },
    { icon: '🏆', name: 'Topic master', got: (p?.topics_completed ?? 0) >= 1 },
    { icon: '⭐', name: '100 points', got: (p?.points ?? 0) >= 100 },
  ];
  return list;
}

/** How much of the profile is filled in. */
const completeness = (p: Profile) => {
  const parts = [p.name, p.role, p.goal, p.bio, p.interests.length ? 'x' : ''];
  return Math.round((100 * parts.filter((x) => x.trim()).length) / parts.length);
};

function ProfileView({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  // The saved note goes away by itself.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(t);
  }, [notice]);
  if (editing) {
    return <ProfileEdit profile={profile} onCancel={() => setEditing(false)}
      onSaved={(p) => { onSaved(p); setEditing(false); setNotice('Profile saved'); document.querySelector('main')?.scrollIntoView?.(); }} />;
  }
  return <ProfileCard profile={profile} notice={notice} onEdit={() => { setNotice(''); setEditing(true); }} />;
}

function ProfileCard({ profile, notice, onEdit }: { profile: Profile; notice: string; onEdit: () => void }) {
  const progress = useLoad<Progress>(`/progress/?tz=${new Date().getTimezoneOffset()}`);
  const sessions = useLoad<SessionSummary[]>('/sessions/');
  const p = progress.data;
  const level = LEVELS.findIndex((l) => l.id === profile.level);
  const done = completeness(profile);
  const earned = badges(p);
  const recent = sessions.data?.slice(0, 4) ?? [];
  return (
    <main className="profile pro" style={{ ['--me' as string]: profile.color }}>
      {notice && <p className="toast" role="status">✓ {notice}</p>}
      <section className="pro-card">
        <div className="pro-cover" aria-hidden />
        <div className="pro-head">
          <span className="profile-avatar" aria-hidden>{(profile.name || profile.email).charAt(0).toUpperCase()}</span>
          <div className="pro-id">
            <h1>{profile.name}</h1>
            <p className="pro-headline">
              {profile.role || 'Learner'} <span className="dot" aria-hidden>•</span> <span className="lvl">{LEVELS[level].name}</span>
            </p>
            <p className="muted small pro-meta">
              <span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 6h18v12H3zM3 7l9 6 9-6" /></svg> {profile.email}</span><span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" /></svg> Joined {joinedOn(profile.joined)}</span>
            </p>
          </div>
          <button type="button" className="pill-button pro-edit" onClick={onEdit}>✏️ Edit profile</button>
        </div>
        {p && (
          <ul className="pro-stats" aria-label="Learning summary">
            <li><strong>{p.lessons}</strong><span>Lessons</span></li>
            <li><strong>{p.topics_started}</strong><span>Topics started</span></li>
            <li><strong>{p.topics_completed}</strong><span>Topics completed</span></li>
            <li><strong>{p.streak}</strong><span>Day streak</span></li>
            <li><strong>{p.points}</strong><span>Points</span></li>
          </ul>
        )}
      </section>

      <div className="pro-grid">
        <div className="pro-main">
          <section className="panel">
            <h2>About</h2>
            {profile.bio ? <p className="bio">{profile.bio}</p>
              : <p className="muted">Nothing here yet. <button type="button" className="link" onClick={onEdit}>Add a short bio</button></p>}
          </section>

          <section className="panel">
            <h2>Learning goal</h2>
            {profile.goal ? <p className="pro-goal"><span aria-hidden>🎯</span>{profile.goal}</p>
              : <p className="muted">No goal set. <button type="button" className="link" onClick={onEdit}>Set a goal</button></p>}
          </section>

          <section className="panel">
            <div className="panel-head"><h2>Recent learning</h2><Link to="/progress">See all →</Link></div>
            {recent.length ? (
              <ul className="pro-recent">
                {recent.map((r) => (
                  <li key={r.id}>
                    <Link to={`/sessions/${r.id}`}><strong>{r.title}</strong></Link>
                    <span className="mode-badges">
                      {MODES.map((m) => <span key={m} className={r.modes?.includes(m) ? 'badge done' : 'badge'}>{r.modes?.includes(m) ? '✓ ' : ''}{m}</span>)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : sessions.data && <p className="muted">No lessons yet. <Link to="/explore">Pick a topic</Link> to start.</p>}
          </section>

          <section className="panel">
            <h2>Badges</h2>
            <ul className="pro-badges">
              {earned.map((b) => (
                <li key={b.name} className={b.got ? 'got' : ''} title={b.got ? 'Earned' : 'Not earned yet'}>
                  <span aria-hidden>{b.icon}</span>{b.name}{!b.got && <span className="sr-only"> (not earned yet)</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="pro-side">
          <section className="panel">
            <h2>Profile strength</h2>
            <div className="bar" role="progressbar" aria-label="Profile complete" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}>
              <span style={{ width: `${done}%` }} />
            </div>
            <p className="muted small">{done === 100 ? 'Your profile is complete.' : `${done}% complete. Add the missing details to finish it.`}</p>
          </section>

          <section className="panel">
            <h2>Skill level</h2>
            <ol className="pro-level" aria-label={`Level: ${LEVELS[level].name}`}>
              {LEVELS.map((l, i) => <li key={l.id} className={i <= level ? 'on' : ''}>{l.name}</li>)}
            </ol>
            <p className="muted small">{LEVELS[level].text}</p>
          </section>

          <section className="panel">
            <h2>Interests</h2>
            {profile.interests.length
              ? <div className="chips">{profile.interests.map((t) => <span key={t} className="chip on">{t}</span>)}</div>
              : <p className="muted">No interests yet. <button type="button" className="link" onClick={onEdit}>Add some</button></p>}
          </section>

          <PasswordForm />
        </aside>
      </div>
    </main>
  );
}

function ProfileEdit({ profile, onSaved, onCancel }: { profile: Profile; onSaved: (p: Profile) => void; onCancel: () => void }) {
  const topics = useLoad<Topic[]>('/topics/?all=1');
  const [form, setForm] = useState(profile);
  const [extra, setExtra] = useState('');
  const save = useAction();
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setForm((f) => ({ ...f, [k]: v })); };
  const has = (t: string) => form.interests.some((i) => i.toLowerCase() === t.toLowerCase());
  const toggle = (t: string) => set('interests', has(t) ? form.interests.filter((i) => i.toLowerCase() !== t.toLowerCase())
    : form.interests.length < MAX_INTERESTS ? [...form.interests, t] : form.interests);
  const changed = JSON.stringify(form) !== JSON.stringify(profile);
  const suggestions = (topics.data ?? []).filter((t) => !t.custom).map((t) => t.title).filter((t) => !has(t)).slice(0, 10);

  return (
    <main className="profile">
      <div className="edit-head">
        <h1>Edit profile</h1>
        <button type="button" className="ghost" onClick={onCancel}>← Back to profile</button>
      </div>
      <div className="profile-grid">
        <form className="panel profile-form" aria-label="About you" onSubmit={(e) => {
          e.preventDefault();
          save.run(async () => {
            const { name, role, level, goal, bio, interests, color } = form;
            const next = await api.patch<Profile>('/auth/profile/', { name, role, level, goal, bio, interests, color });
            onSaved(next);
          });
        }}>
          <h2>About you</h2>
          <div className="two">
            <label>Name<input value={form.name} required maxLength={100} autoComplete="name" onChange={(e) => set('name', e.target.value)} /></label>
            <label>What you do<input value={form.role} maxLength={80} placeholder="Student, developer, teacher…" onChange={(e) => set('role', e.target.value)} /></label>
          </div>
          <label>Learning goal<input value={form.goal} maxLength={160} placeholder="For example: get my first DevOps job" onChange={(e) => set('goal', e.target.value)} /></label>
          <label>About me<textarea value={form.bio} maxLength={400} rows={3} placeholder="A line or two about you and how you like to learn."
            onChange={(e) => set('bio', e.target.value)} /><span className="count">{form.bio.length}/400</span></label>

          <fieldset>
            <legend>Your level</legend>
            <div className="level-pick">
              {LEVELS.map((l) => (
                <label key={l.id} className={form.level === l.id ? 'on' : ''}>
                  <input type="radio" name="level" value={l.id} checked={form.level === l.id} onChange={() => set('level', l.id)} />
                  <strong>{l.name}</strong><span>{l.text}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Interests <span className="muted small">({form.interests.length}/{MAX_INTERESTS})</span></legend>
            <div className="chips">
              {form.interests.map((t) => (
                <button key={t} type="button" className="chip on" aria-label={`Remove ${t}`} onClick={() => toggle(t)}>{t} <span aria-hidden>×</span></button>
              ))}
              {suggestions.map((t) => (
                <button key={t} type="button" className="chip" aria-label={`Add ${t}`} onClick={() => toggle(t)}><span aria-hidden>+</span> {t}</button>
              ))}
            </div>
            <div className="row add-interest">
              <input aria-label="Add your own interest" placeholder="Add your own, such as Rust" maxLength={40} value={extra}
                onChange={(e) => setExtra(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (extra.trim() && !has(extra.trim())) toggle(extra.trim()); setExtra(''); } }} />
              <button type="button" className="ghost" disabled={!extra.trim() || form.interests.length >= MAX_INTERESTS}
                onClick={() => { if (!has(extra.trim())) toggle(extra.trim()); setExtra(''); }}>Add</button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Avatar colour</legend>
            <div className="swatches">
              {profile.colors.map((c) => (
                <button key={c} type="button" className={form.color === c ? 'swatch on' : 'swatch'} style={{ background: c }}
                  aria-label={`Colour ${c}`} aria-pressed={form.color === c} onClick={() => set('color', c)} />
              ))}
            </div>
          </fieldset>

          <ErrorNote text={save.error} />
          <div className="form-end">
            <button type="button" className="ghost" disabled={save.busy} onClick={onCancel}>Cancel</button>
            <button className="pill-button save" disabled={!changed || save.busy || !form.name.trim()}>{save.busy ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>

        <aside className="profile-side">
          <section className="panel edit-preview" style={{ ['--me' as string]: form.color }}>
            <h2>Preview</h2>
            <span className="profile-avatar small-avatar" aria-hidden>{(form.name || profile.email).charAt(0).toUpperCase()}</span>
            <strong>{form.name || 'Your name'}</strong>
            <span className="muted">{form.role || 'Learner'} · {LEVELS.find((l) => l.id === form.level)!.name}</span>
            {form.goal && <span className="pro-goal small"><span aria-hidden>🎯</span>{form.goal}</span>}
          </section>
        </aside>
      </div>
    </main>
  );
}

function PasswordForm() {
  const action = useAction();
  const [done, setDone] = useState(false);
  return (
    <form className="panel password-form" aria-label="Change password" onSubmit={(e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const body = Object.fromEntries(new FormData(f));
      setDone(false);
      action.run(async () => { await api.post('/auth/password/', body); f.reset(); setDone(true); });
    }}>
      <h2>Change password</h2>
      <label>Current password<input name="current" type="password" required autoComplete="current-password" /></label>
      <label>New password<input name="new" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /></label>
      <ErrorNote text={action.error} />
      {done && <p className="saved" role="status">✓ Password changed. You stay signed in here.</p>}
      <button className="ghost" disabled={action.busy}>{action.busy ? 'Changing…' : 'Change password'}</button>
    </form>
  );
}
