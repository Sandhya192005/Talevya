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

const PERKS = ['Free to start', 'Text, voice and video stories', 'Quizzes and progress tracking'];

/** How strong a new password looks, from 0 to 4, with a word for it. */
export function strength(password: string): [number, string] {
  if (!password) return [0, ''];
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (password.length < 8) score = 0;
  return [score, ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][score]];
}

export function AuthPage({ onUser }: { onUser: (u: User) => void }) {
  const [creating, setCreating] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const first = useRef<HTMLInputElement>(null);
  // Switching between logging in and signing up puts the cursor in the first field.
  useEffect(() => { first.current?.focus(); }, [creating]);
  const [score, word] = strength(password);
  const show = (making: boolean) => { setCreating(making); setReveal(false); };
  return (
    <div className="auth-page">
      <header className="auth-top">
        <div className="auth-brand"><Logo size={54} /><span>Talevya</span></div>
        <nav className="auth-actions" aria-label="Account">
          <span className="auth-ask">{creating ? 'Already have an account?' : 'New to Talevya?'}</span>
          <button type="button" className="pill-button" onClick={() => show(!creating)}>{creating ? 'Log in' : 'Sign up'}</button>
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

        <form className="auth-card" aria-label={creating ? 'Sign up' : 'Log in'} onSubmit={(e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            const r = await api.post<{ user: User }>(creating ? '/auth/register/' : '/auth/login/', body);
            onUser(r.user);
          });
        }}>
          <div className={creating ? 'auth-switcher up' : 'auth-switcher'} role="tablist" aria-label="Log in or sign up">
            <span className="auth-thumb" aria-hidden />
            <button type="button" role="tab" aria-selected={!creating} onClick={() => show(false)}>Log in</button>
            <button type="button" role="tab" aria-selected={creating} onClick={() => show(true)}>Sign up</button>
          </div>
          <div className="auth-head" key={creating ? 'up' : 'in'}>
            <span className={creating ? 'auth-badge logo' : 'auth-badge'} aria-hidden>{creating ? <Logo size={40} /> : '👋'}</span>
            <div>
              {creating ? <h2>Welcome to Talevya</h2> : (
                <>
                  <h2>Welcome back</h2>
                  <p className="muted">Log in to continue your learning journey.</p>
                </>
              )}
            </div>
          </div>
          {creating && (
            <ul className="auth-perks">{PERKS.map((x) => <li key={x}><span aria-hidden>✓</span>{x}</li>)}</ul>
          )}
          {creating && (
            <label className="auth-field">Name<input ref={first} name="name" required maxLength={100} autoComplete="name" placeholder="Your name" /></label>
          )}
          <label className="auth-field">Email<input ref={creating ? undefined : first} name="email" type="email" required maxLength={150} autoComplete="email" placeholder="you@email.com" /></label>
          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <div className="auth-pass">
              <input id="auth-password" name="password" type={reveal ? 'text' : 'password'} required minLength={creating ? 8 : 1}
                autoComplete={creating ? 'new-password' : 'current-password'} placeholder={creating ? 'At least 8 characters' : 'Your password'}
                value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="auth-eye" aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
                {reveal ? 'Hide' : 'Show'}
              </button>
            </div>
            {creating && password && (
              <div className={`auth-strength s${score}`} aria-live="polite">
                <span className="bars" aria-hidden>{[1, 2, 3, 4].map((n) => <i key={n} className={n <= score ? 'on' : ''} />)}</span>
                <span>Password strength: {word}</span>
              </div>
            )}
          </div>
          <ErrorNote text={error} />
          <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Log in'}</button>
          <p className="auth-switch">
            {creating ? 'Already have an account?' : 'New to Talevya?'}{' '}
            <button type="button" className="link" onClick={() => show(!creating)}>{creating ? 'Log in' : 'Sign up for free'}</button>
          </p>
        </form>
      </main>
      <p className="dash-foot auth-foot"><span aria-hidden>✦</span> Explore. Learn. Grow — with Talevya <span aria-hidden>💜</span></p>
    </div>
  );
}
