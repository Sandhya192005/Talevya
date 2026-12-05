import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, newId } from '../api/client';
import type { Scan } from '../api/types';
import { StartLearning } from '../components/StartLearning';
import { Card, ErrorNote, Loading } from '../components/ui';
import { Camera } from '../features/scan/Camera';
import { boxFrom, cropToJpeg, rotateRight, usable, type Box } from '../features/scan/crop';
import { useAction } from '../lib/hooks';

export function ScanPage() {
  const [url, setUrl] = useState('');
  const [params] = useSearchParams();
  const [camera, setCamera] = useState(params.get('camera') === '1');
  const [cropping, setCropping] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const { busy, error, run } = useAction();
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const choose = (b: Blob) => {
    setUrl(URL.createObjectURL(b));
    setBox(null);
    setCropping(false);
    setBad(false);
    setCamera(false);
    setScan(null);
  };
  const at = (e: PointerEvent) => {
    const r = img.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const read = () => run(async () => {
    const form = new FormData();
    form.append('request_id', newId());
    form.append('image', await cropToJpeg(img.current!, box), 'page.jpg');
    const s = await api.post<Scan>('/scans/', form);
    setScan(s);
    setText(s.text);
  });

  return (
    <main>
      <h1>Scan a book page</h1>
      <Card title="Your picture">
        {camera ? <Camera onPhoto={choose} onClose={() => setCamera(false)} /> : (
          <div className="row">
            <button onClick={() => setCamera(true)}>📷 Use camera</button>
            {/* Opens the phone's own camera app, which also works without HTTPS. */}
            <label className="button ghost phone-only">Phone camera app
              <input type="file" className="hidden-input" accept="image/jpeg,image/png,image/webp" capture="environment"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = ''; }} />
            </label>
            <label className="button ghost">Upload picture
              <input type="file" className="hidden-input" accept="image/jpeg,image/png,image/webp"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = ''; }} />
            </label>
          </div>
        )}
        {url && !camera && !bad && (
          <>
            <div className="row">
              <button className="ghost" aria-pressed={cropping} disabled={busy}
                onClick={() => { setCropping(!cropping); setBox(null); }}>
                {cropping ? 'Use whole page' : 'Pick one paragraph'}
              </button>
              <button className="ghost" disabled={busy}
                onClick={() => run(async () => choose(await rotateRight(img.current!)))}>↻ Rotate</button>
            </div>
            {cropping && <p className="muted">Drag over the paragraph you want.</p>}
            <div className={cropping ? 'crop on' : 'crop'}
              onPointerDown={(e) => { if (!cropping || busy) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); setBox(null); }}
              onPointerMove={(e) => { if (from.current) setBox(boxFrom(from.current, at(e))); }}
              onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
              <img ref={img} src={url} alt="Page to scan" draggable={false} onError={() => setBad(true)} />
              {box && <div className="selection" style={{
                left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`,
              }} />}
            </div>
            {busy ? <Loading text="Reading the page…" />
              : <button disabled={cropping && !usable(box)} onClick={read}>{usable(box) ? 'Read selected part' : cropping ? 'Select a paragraph first' : 'Read whole page'}</button>}
          </>
        )}
        <ErrorNote text={bad ? 'That picture could not be opened. Use JPEG, PNG or WebP.' : error} />
      </Card>
      {scan && (
        <>
          <Card title={scan.title}>
            <div className="chips">{scan.concepts.map((c) => <span className="chip" key={c}>{c}</span>)}</div>
            <label htmlFor="scanned">Check the text and correct any mistakes</label>
            <textarea id="scanned" rows={10} maxLength={12000} value={text} onChange={(e) => setText(e.target.value)} />
          </Card>
          <StartLearning source={{ scan: scan.id }}
            before={async () => { if (text !== scan.text) setScan(await api.patch<Scan>(`/scans/${scan.id}/`, { text })); }} />
        </>
      )}
    </main>
  );
}
