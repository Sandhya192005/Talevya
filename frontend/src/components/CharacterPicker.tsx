import type { Character } from '../api/types';
import { useLoad } from '../lib/hooks';
import { ErrorNote, Loading } from './ui';

const LABELS: Record<string, string> = {
  animal: 'Animals', cartoon: 'Cartoon', superhero: 'Superheroes', fantasy: 'Fantasy',
  weapon: 'Weapons', tool: 'Tools', vehicle: 'Vehicles',
};
const MAX = 5;

export function CharacterPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { data, error } = useLoad<Character[]>('/characters/');
  if (!data) return error ? <ErrorNote text={error} /> : <Loading />;
  const toggle = (id: number) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div>
      <p className="muted">Choose up to {MAX}. {value.length} selected.</p>
      {Object.entries(LABELS).map(([kind, label]) => (
        <fieldset key={kind}>
          <legend>{label}</legend>
          <div className="chips">
            {data.filter((c) => c.kind === kind).map((c) => {
              const on = value.includes(c.id);
              return (
                <button type="button" key={c.id} className={on ? 'chip on' : 'chip'} aria-pressed={on}
                  disabled={!on && value.length >= MAX} onClick={() => toggle(c.id)}>
                  <span aria-hidden>{c.emoji}</span> {c.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
