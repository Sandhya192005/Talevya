import { useEffect, useRef, useState } from 'react';
import { ErrorNote } from '../../components/ui';

export function Camera({ onPhoto, onClose }: { onPhoto: (b: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | undefined;
    let closed = false;
    const open = async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('unavailable');
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 2560 } },
        });
        if (closed) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      } catch {
        if (!closed) setError('The camera is not available. Allow access, or upload a picture instead.');
      }
    };
    open();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  const shoot = () => {
    const v = video.current!;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => b && onPhoto(b), 'image/jpeg', 0.92);
  };
  return (
    <div>
      <video ref={video} autoPlay playsInline muted className="camera" onLoadedMetadata={() => setReady(true)} />
      <ErrorNote text={error} />
      <div className="row">
        <button disabled={!ready} onClick={shoot}>Take photo</button>
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
