import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { User } from '../api/types';
import { Logo } from '../components/Shell';
import { ErrorNote } from '../components/ui';
import { useAction } from '../lib/hooks';
import { HeroStage } from './DashboardPage';

const MODES = [
  { icon: '📖', name: 'Text story', tone: 'blue' },
  { icon: '🎧', name: 'Voice story', tone: 'violet' },
  { icon: '🎬', name: 'Video story', tone: 'teal' },
];

export function AuthPage({ onUser }: { onUser: (u: User) => void }) {
  const [creating, setCreating] = useState(false);
  const { busy, error, run } = useAction();
  const first = useRef<HTMLInputElement>(null);
  // Switching between signing in and signing up puts the cursor in the first field.
  useEffect(() => { first.current?.focus(); }, [creating]);
  return (
    <div className="auth-page">
      <header className="auth-top">
        <div className="auth-brand"><Logo size={54} /><span>Talevya</span></div>
        <nav className="auth-actions" aria-label="Account">
          <button type="button" className={creating ? 'ghost' : 'ghost on'} aria-pressed={!creating} onClick={() => setCreating(false)}>Sign in</button>
          <button type="button" className={creating ? 'pill-button on' : 'pill-button'} aria-pressed={creating} onClick={() => setCreating(true)}>Create account</button>
        </nav>
      </header>

      <main className="auth-body">
        <section className="auth-intro">
          <h1>Learn any technology <span className="grad">as a story</span></h1>
          <p>Pick a topic or scan a book page. Talevya turns it into a story, then shows what each part really means.</p>
          <ul className="auth-modes">
            {MODES.map((m) => <li key={m.name} className={m.tone}><span aria-hidden>{m.icon}</span>{m.name}</li>)}
          </ul>
          <div className="auth-art"><HeroStage /></div>
        </section>

        <form className="auth-card" aria-label={creating ? 'Create your account' : 'Sign in'} onSubmit={(e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            const r = await api.post<{ user: User }>(creating ? '/auth/register/' : '/auth/login/', body);
            onUser(r.user);
          });
        }}>
          <div className="auth-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={!creating} onClick={() => setCreating(false)}>Sign in</button>
            <button type="button" role="tab" aria-selected={creating} onClick={() => setCreating(true)}>Create account</button>
          </div>
          <h2>{creating ? 'Create your free account' : 'Welcome back'}</h2>
          <p className="muted">{creating ? 'Start your first story in a minute.' : 'Sign in to pick up where you left off.'}</p>
          {creating && (
            <label>Name<input ref={first} name="name" required maxLength={100} autoComplete="name" placeholder="Your name" /></label>
          )}
          <label>Email<input ref={creating ? undefined : first} name="email" type="email" required maxLength={150} autoComplete="email" placeholder="you@email.com" /></label>
          <label>Password<input name="password" type="password" required minLength={creating ? 8 : 1}
            autoComplete={creating ? 'new-password' : 'current-password'} placeholder={creating ? 'At least 8 characters' : 'Your password'} /></label>
          <ErrorNote text={error} />
          <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
          <p className="auth-switch">
            {creating ? 'Already have an account?' : 'New to Talevya?'}{' '}
            <button type="button" className="link" onClick={() => setCreating(!creating)}>{creating ? 'Sign in' : 'Create an account'}</button>
          </p>
        </form>
      </main>
      <p className="dash-foot auth-foot"><span aria-hidden>✦</span> Explore. Learn. Grow — with Talevya <span aria-hidden>💜</span></p>
    </div>
  );
}
