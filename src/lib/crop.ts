import { loadImage } from "./image";

/** A corner point in normalised (0..1) image coordinates. */
export type Point = { x: number; y: number };
/** Four corners, clockwise from top-left. */
export type Quad = [Point, Point, Point, Point];

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Estimates document bounds from edge energy. Returns a rectangular quad
 * around the detected content, or the full frame when nothing stands out.
 */
export async function detectDocumentQuad(src: string): Promise<Quad> {
  const img = await loadImage(src);
  const w = 160;
  const h = Math.max(1, Math.round((img.height / img.width) * w));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return FULL_QUAD;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const colEnergy = new Float32Array(w);
  const rowEnergy = new Float32Array(h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const c = lum[y * w + x] ?? 0;
      const gx = Math.abs((lum[y * w + x + 1] ?? c) - c);
      const gy = Math.abs((lum[(y + 1) * w + x] ?? c) - c);
      const e = gx + gy;
      colEnergy[x] = (colEnergy[x] ?? 0) + e;
      rowEnergy[y] = (rowEnergy[y] ?? 0) + e;
    }
  }

  const bounds = (energy: Float32Array) => {
    let max = 0;
    for (const v of energy) if (v > max) max = v;
    if (max <= 0) return null;
    const threshold = max * 0.18;
    let start = -1;
    let end = -1;
    for (let i = 0; i < energy.length; i += 1) {
      if ((energy[i] ?? 0) >= threshold) {
        if (start < 0) start = i;
        end = i;
      }
    }
    if (start < 0 || end - start < energy.length * 0.2) return null;
    return [start / energy.length, (end + 1) / energy.length] as const;
  };

  const xb = bounds(colEnergy);
  const yb = bounds(rowEnergy);
  if (!xb || !yb) return FULL_QUAD;

  const pad = 0.012;
  const x0 = clamp01(xb[0] - pad);
  const x1 = clamp01(xb[1] + pad);
  const y0 = clamp01(yb[0] - pad);
  const y1 = clamp01(yb[1] + pad);
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/**
 * Perspective-corrects the quad region of an image into an upright rectangle
 * (projective unit-square-to-quad mapping, sampled per output pixel).
 */
export async function warpPerspective(
  src: string,
  quad: Quad,
  quality = 0.85,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(src);
  const sw = img.width;
  const sh = img.height;

  const source = document.createElement("canvas");
  source.width = sw;
  source.height = sh;
  const sctx = source.getContext("2d");
  if (!sctx) throw new Error("Canvas is not available in this browser");
  sctx.drawImage(img, 0, 0);
  const sdata = sctx.getImageData(0, 0, sw, sh).data;

  const px = quad.map((p) => ({ x: p.x * sw, y: p.y * sh }));
  const [p0, p1, p2, p3] = px as [Point, Point, Point, Point];
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const outW = Math.max(64, Math.round(Math.max(dist(p0, p1), dist(p3, p2))));
  const outH = Math.max(64, Math.round(Math.max(dist(p0, p3), dist(p1, p2))));

  // Unit square -> quad projective transform (Heckbert).
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let a: number;
  let b: number;
  let c: number;
  let d: number;
  let e: number;
  let f: number;
  let g = 0;
  let hh = 0;
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
    a = p1.x - p0.x;
    b = p2.x - p1.x;
    c = p0.x;
    d = p1.y - p0.y;
    e = p2.y - p1.y;
    f = p0.y;
  } else {
    const dx1 = p1.x - p2.x;
    const dx2 = p3.x - p2.x;
    const dy1 = p1.y - p2.y;
    const dy2 = p3.y - p2.y;
    const den = dx1 * dy2 - dy1 * dx2 || 1e-9;
    g = (sx * dy2 - sy * dx2) / den;
    hh = (dx1 * sy - dy1 * sx) / den;
    a = p1.x - p0.x + g * p1.x;
    b = p3.x - p0.x + hh * p3.x;
    c = p0.x;
    d = p1.y - p0.y + g * p1.y;
    e = p3.y - p0.y + hh * p3.y;
    f = p0.y;
  }

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const octx = out.getContext("2d");
  if (!octx) throw new Error("Canvas is not available in this browser");
  const frame = octx.createImageData(outW, outH);
  const odata = frame.data;

  for (let y = 0; y < outH; y += 1) {
    const v = (y + 0.5) / outH;
    for (let x = 0; x < outW; x += 1) {
      const u = (x + 0.5) / outW;
      const w = g * u + hh * v + 1 || 1e-9;
      const srcX = Math.round((a * u + b * v + c) / w);
      const srcY = Math.round((d * u + e * v + f) / w);
      const oi = (y * outW + x) * 4;
      if (srcX < 0 || srcY < 0 || srcX >= sw || srcY >= sh) {
        odata[oi + 3] = 255;
        continue;
      }
      const si = (srcY * sw + srcX) * 4;
      odata[oi] = sdata[si] ?? 0;
      odata[oi + 1] = sdata[si + 1] ?? 0;
      odata[oi + 2] = sdata[si + 2] ?? 0;
      odata[oi + 3] = 255;
    }
  }

  octx.putImageData(frame, 0, 0);
  return { dataUrl: out.toDataURL("image/jpeg", quality), width: outW, height: outH };
}
