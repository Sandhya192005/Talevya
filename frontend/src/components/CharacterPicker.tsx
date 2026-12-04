import type { Character } from '../api/types';
import { useLoad } from '../lib/hooks';
import { GuideAvatar, ROLES } from './Guide';
import { ErrorNote, Loading } from './ui';

const MAX = 2;

export function CharacterPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { data, error } = useLoad<Character[]>('/characters/');
  if (!data) return error ? <ErrorNote text={error} /> : <Loading />;
  const toggle = (id: number) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div>
      <p className="muted">Pick one or two guides to present your lessons. {value.length} of {MAX} selected.</p>
      <div className="guides">
        {data.map((c) => {
          const on = value.includes(c.id);
          return (
            <button type="button" key={c.id} className={on ? 'guide-card on' : 'guide-card'} aria-pressed={on}
              disabled={!on && value.length >= MAX} onClick={() => toggle(c.id)}>
              <GuideAvatar role={c.kind} size={64} />
              <span><strong>{c.name}</strong><small>{c.role}</small></span>
              <span className="muted">{ROLES[c.kind]?.about}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
