export type Box = { x: number; y: number; w: number; h: number };

/** A box from two corners, each a 0-1 fraction of the picture. */
export function boxFrom(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  const c = (v: number) => Math.min(1, Math.max(0, v));
  const [x1, x2] = [c(a.x), c(b.x)].sort((m, n) => m - n);
  const [y1, y2] = [c(a.y), c(b.y)].sort((m, n) => m - n);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export const usable = (b: Box | null): b is Box => !!b && b.w > 0.03 && b.h > 0.02;

/** Draws the chosen part, scaled down so phone photos stay under the upload limit. */
export function cropToJpeg(img: HTMLImageElement, box: Box | null): Promise<Blob> {
  const b = usable(box) ? box : { x: 0, y: 0, w: 1, h: 1 };
  const [sw, sh] = [b.w * img.naturalWidth, b.h * img.naturalHeight];
  const scale = Math.min(1, 2200 / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, b.x * img.naturalWidth, b.y * img.naturalHeight, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) =>
    canvas.toBlob((blob) => (blob ? ok(blob) : fail(new Error('Could not prepare the picture.'))), 'image/jpeg', 0.9));
}
