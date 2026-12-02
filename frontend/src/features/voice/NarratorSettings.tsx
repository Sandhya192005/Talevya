import { useEffect, useState } from 'react';
import { englishVoices, getNarrator, setNarrator, speak, watchVoices, type Narrator } from '../../lib/speech';

export function NarratorSettings({ onChange }: { onChange: () => void }) {
  const [narrator, setState] = useState(getNarrator);
  const [voices, setVoices] = useState(englishVoices);
  useEffect(() => watchVoices(() => setVoices(englishVoices())), []);
  const update = (change: Partial<Narrator>) => {
    const n = { ...narrator, ...change };
    setState(n);
    setNarrator(n);
    onChange();
    speak('Hello, I am your narrator.');
  };
  return (
    <details>
      <summary>Narrator voice and speed</summary>
      <div className="row">
        <label>Voice{' '}
          <select value={voices.some((v) => v.voiceURI === narrator.voice) ? narrator.voice : ''}
            onChange={(e) => update({ voice: e.target.value })}>
            <option value="">Default</option>
            {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
          </select>
        </label>
        <label>Speed{' '}
          <select value={narrator.rate} onChange={(e) => update({ rate: Number(e.target.value) })}>
            <option value={0.8}>Slow</option>
            <option value={1}>Normal</option>
            <option value={1.2}>Fast</option>
          </select>
        </label>
      </div>
    </details>
  );
}
