import type { ReactNode } from 'react';

export const ErrorNote = ({ text }: { text?: string }) =>
  text ? <p className="error" role="alert">{text}</p> : null;

export const Loading = ({ text = 'Loading…' }: { text?: string }) => (
  <p className="loading" role="status"><span className="spinner" aria-hidden />{text}</p>
);

export function Start({ title, text, busy, error, onStart }: {
  title: string; text: string; busy: boolean; error: string; onStart: () => void;
}) {
  return (
    <section className="card start">
      <h2>{title}</h2>
      <p>{text}</p>
      {busy ? <Loading text="Preparing your lesson. This can take up to a minute." />
        : <button onClick={onStart}>Create</button>}
      <ErrorNote text={error} />
    </section>
  );
}

export const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card"><h2>{title}</h2>{children}</section>
);
