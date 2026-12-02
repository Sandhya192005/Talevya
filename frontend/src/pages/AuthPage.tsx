import { useState } from 'react';
import { api } from '../api/client';
import type { User } from '../api/types';
import { ErrorNote } from '../components/ui';
import { useAction } from '../lib/hooks';

export function AuthPage({ onUser }: { onUser: (u: User) => void }) {
  const [creating, setCreating] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <main className="auth">
      <p className="brand">📖 Talevya</p>
      <h1>Hard ideas, told as stories</h1>
      <form className="card" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          const r = await api.post<{ user: User }>(creating ? '/auth/register/' : '/auth/login/', body);
          onUser(r.user);
        });
      }}>
        {creating && <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>}
        <label>Email<input name="email" type="email" required maxLength={150} autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={creating ? 8 : 1}
          autoComplete={creating ? 'new-password' : 'current-password'} /></label>
        <ErrorNote text={error} />
        <button disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="link" onClick={() => setCreating(!creating)}>
          {creating ? 'I already have an account' : 'Create a new account'}
        </button>
      </form>
    </main>
  );
}
