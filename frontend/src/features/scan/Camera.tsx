import { useEffect, useRef, useState } from 'react';
import { ErrorNote, Loading } from '../../components/ui';
import { cameraError } from './cameraError';

type Facing = 'environment' | 'user';

export function Camera({ onPhoto, onClose }: { onPhoto: (b: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [several, setSeveral] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | undefined;
    let closed = false;
    const open = async () => {
      try {
        if (!navigator.mediaDevices) {
          setError(cameraError('Insecure'));
          return;
        }
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 2560 }, height: { ideal: 1440 } },
        });
        if (closed) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        s.getVideoTracks()[0]?.addEventListener('ended', () => {
          setReady(false);
          setError('The camera was disconnected. Close it and try again.');
        });
        if (video.current) video.current.srcObject = s;
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!closed) setSeveral(devices.filter((d) => d.kind === 'videoinput').length > 1);
      } catch (e) {
        if (!closed) setError(cameraError(e instanceof Error ? e.name : ''));
      }
    };
    open();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);
  const shoot = () => {
    const v = video.current!;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => (b ? onPhoto(b) : setError('The photo could not be taken. Try again.')), 'image/jpeg', 0.92);
  };
  const swap = () => {
    setReady(false);
    setError('');
    setFacing(facing === 'user' ? 'environment' : 'user');
  };
  return (
    <div>
      {!ready && !error && <Loading text="Opening the camera. Allow access if your browser asks." />}
      <video ref={video} autoPlay playsInline muted className="camera" hidden={!ready}
        onLoadedMetadata={() => setReady(true)} />
      <ErrorNote text={error} />
      {ready && <p className="muted">Fill the frame with the page, in good light, and hold steady.</p>}
      <div className="row">
        <button disabled={!ready} onClick={shoot}>Take photo</button>
        {several && <button className="ghost" onClick={swap}>Switch camera</button>}
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
