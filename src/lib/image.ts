import type { FilterId } from "./types";

export const FILTER_LABELS: Record<FilterId, string> = {
  original: "Original",
  document: "Document",
  grayscale: "Grayscale",
  blackwhite: "Black & white",
  photo: "Photo",
};

export const FILTER_IDS: FilterId[] = ["original", "document", "grayscale", "blackwhite", "photo"];

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the image"));
    img.src = src;
  });
}

function applyPixels(data: Uint8ClampedArray, filter: FilterId, brightness: number, contrast: number) {
  const b = brightness;
  const c = contrast;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] ?? 0;
    let g = data[i + 1] ?? 0;
    let bl = data[i + 2] ?? 0;

    if (filter === "grayscale" || filter === "document" || filter === "blackwhite") {
      const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
      r = g = bl = lum;
    }

    const adjust = (v: number) => {
      let x = (v - 128) * c + 128 + b;
      if (filter === "document") x = (x - 128) * 1.18 + 136;
      if (x < 0) x = 0;
      if (x > 255) x = 255;
      return x;
    };

    r = adjust(r);
    g = adjust(g);
    bl = adjust(bl);

    if (filter === "blackwhite") {
      const v = r > 145 ? 255 : 0;
      r = g = bl = v;
    }

    if (filter === "photo") {
      r = Math.min(255, r * 1.06);
      bl = Math.min(255, bl * 1.03);
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = bl;
  }
}

export type ProcessOptions = {
  filter: FilterId;
  rotation: number;
  brightness: number;
  contrast: number;
  maxSize?: number;
  quality?: number;
};

/** Renders a source image through the scan pipeline and returns a JPEG data URL. */
export async function processImage(
  src: string,
  options: ProcessOptions,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(src);
  const max = options.maxSize ?? 2000;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const rot = ((options.rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser");

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (options.filter !== "original" || options.brightness !== 0 || options.contrast !== 1) {
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyPixels(frame.data, options.filter, options.brightness, options.contrast);
    ctx.putImageData(frame, 0, 0);
  }

  return {
    dataUrl: canvas.toDataURL("image/jpeg", options.quality ?? 0.82),
    width: canvas.width,
    height: canvas.height,
  };
}

/** Draws an image into a canvas and returns a JPEG data URL at a given quality. */
export async function recompress(src: string, quality: number, maxSize = 1600): Promise<string> {
  const result = await processImage(src, {
    filter: "original",
    rotation: 0,
    brightness: 0,
    contrast: 1,
    maxSize,
    quality,
  });
  return result.dataUrl;
}
