/**
 * PDF engine. Everything runs in the browser — no document ever leaves the
 * device. pdfjs-dist and pdf-lib are imported lazily so they never enter the
 * SSR bundle or the initial page payload.
 */
import { bytesToDataUrl, dataUrlToBlob } from "./format";
import type { DocPage } from "./types";
import { uid } from "./format";

type PdfJs = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfJs> | null = null;

async function getPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

async function getPdfLib() {
  return import("pdf-lib");
}

export async function toBytes(input: string | Blob | ArrayBuffer): Promise<Uint8Array> {
  if (typeof input === "string") {
    return new Uint8Array(await dataUrlToBlob(input).arrayBuffer());
  }
  if (input instanceof Blob) return new Uint8Array(await input.arrayBuffer());
  return new Uint8Array(input);
}

/** Renders every page of a PDF to image data URLs. */
export async function renderPdf(
  input: string | Blob,
  opts: { scale?: number; quality?: number; onProgress?: (done: number, total: number) => void } = {},
): Promise<DocPage[]> {
  const pdfjs = await getPdfJs();
  const bytes = await toBytes(input);
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages: DocPage[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: opts.scale ?? 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available in this browser");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    pages.push({
      id: uid("pg"),
      image: canvas.toDataURL("image/jpeg", opts.quality ?? 0.8),
      width: canvas.width,
      height: canvas.height,
    });
    opts.onProgress?.(i, doc.numPages);
  }
  await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  return pages;
}

export async function pdfPageCount(input: string | Blob): Promise<number> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  return doc.getPageCount();
}

/** Builds a PDF from page images, one image per page, sized to the image. */
export async function imagesToPdf(images: string[]): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const pdf = await PDFDocument.create();
  for (const image of images) {
    const bytes = await toBytes(image);
    const isPng = image.startsWith("data:image/png");
    const embedded = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const page = pdf.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
  }
  return pdf.save();
}

export async function mergePdfs(inputs: (string | Blob)[]): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const out = await PDFDocument.create();
  for (const input of inputs) {
    const src = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}

/** Parses "1-3, 5, 8-" into zero-based page indices bounded by total. */
export function parsePageRanges(spec: string, total: number): number[] {
  const out = new Set<number>();
  for (const raw of spec.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d+)?\s*-\s*(\d+)?$/.exec(raw);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 1;
      const end = m[2] ? parseInt(m[2], 10) : total;
      for (let i = start; i <= Math.min(end, total); i += 1) if (i >= 1) out.add(i - 1);
    } else if (/^\d+$/.test(raw)) {
      const n = parseInt(raw, 10);
      if (n >= 1 && n <= total) out.add(n - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export async function extractPages(input: string | Blob, indices: number[]): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const src = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const valid = indices.filter((i) => i >= 0 && i < src.getPageCount());
  if (!valid.length) throw new Error("That page selection is empty");
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function removePages(input: string | Blob, indices: number[]): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const src = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  const keep = src.getPageIndices().filter((i) => !indices.includes(i));
  if (!keep.length) throw new Error("That would remove every page");
  return extractPages(input, keep);
}

export async function reorderPdf(input: string | Blob, order: number[]): Promise<Uint8Array> {
  return extractPages(input, order);
}

export async function rotatePdfPages(input: string | Blob, angle: number): Promise<Uint8Array> {
  const { PDFDocument, degrees } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  pdf.getPages().forEach((page) => {
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  });
  return pdf.save();
}

/** Re-renders pages as compressed JPEGs and rebuilds the PDF. */
export async function compressPdf(
  input: string | Blob,
  quality = 0.6,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const pages = await renderPdf(
    input,
    onProgress ? { scale: 1.1, quality, onProgress } : { scale: 1.1, quality },
  );
  return imagesToPdf(pages.map((p) => p.image));
}

export async function addPageNumbers(
  input: string | Blob,
  opts: { start?: number; prefix?: string } = {},
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const start = opts.start ?? 1;
  pdf.getPages().forEach((page, i) => {
    const label = `${opts.prefix ?? ""}${start + i}`;
    const size = 10;
    const width = font.widthOfTextAtSize(label, size);
    page.drawText(label, {
      x: page.getWidth() / 2 - width / 2,
      y: 22,
      size,
      font,
      color: rgb(0.35, 0.35, 0.4),
    });
  });
  return pdf.save();
}

export async function watermarkPdf(
  input: string | Blob,
  text: string,
  opacity = 0.18,
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, degrees, rgb } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.getPages().forEach((page) => {
    const { width, height } = page.getSize();
    const size = Math.max(24, Math.min(width, height) / (text.length * 0.06 + 6));
    const textWidth = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: width / 2 - (textWidth / 2) * 0.72,
      y: height / 2 - size,
      size,
      font,
      color: rgb(0.2, 0.4, 0.85),
      opacity,
      rotate: degrees(35),
    });
  });
  return pdf.save();
}

export type PdfMetadata = {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
};

export async function readPdfMetadata(input: string | Blob): Promise<PdfMetadata> {
  const { PDFDocument } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  return {
    title: pdf.getTitle() ?? "",
    author: pdf.getAuthor() ?? "",
    subject: pdf.getSubject() ?? "",
    keywords: (pdf.getKeywords() ?? "") as string,
  };
}

export async function writePdfMetadata(
  input: string | Blob,
  meta: PdfMetadata,
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  if (meta.title !== undefined) pdf.setTitle(meta.title);
  if (meta.author !== undefined) pdf.setAuthor(meta.author);
  if (meta.subject !== undefined) pdf.setSubject(meta.subject);
  if (meta.keywords !== undefined) pdf.setKeywords(meta.keywords.split(/,\s*/).filter(Boolean));
  return pdf.save();
}

/** Extracts the embedded text layer, page by page. */
export async function extractPdfText(input: string | Blob): Promise<string> {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: await toBytes(input) }).promise;
  const chunks: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    chunks.push(`--- Page ${i} ---\n${text}`);
  }
  await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  return chunks.join("\n\n");
}

/** Stamps signature/text overlays (normalised coordinates) onto a PDF. */
export type Overlay = {
  page: number;
  /** 0..1 relative to page width/height, origin top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "image" | "text";
  value: string;
};

export async function applyOverlays(input: string | Blob, overlays: Overlay[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const pdf = await PDFDocument.load(await toBytes(input), { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  for (const overlay of overlays) {
    const page = pages[overlay.page];
    if (!page) continue;
    const { width, height } = page.getSize();
    const px = overlay.x * width;
    const pw = overlay.w * width;
    const ph = overlay.h * height;
    const py = height - overlay.y * height - ph;
    if (overlay.kind === "image") {
      const bytes = await toBytes(overlay.value);
      const img = overlay.value.startsWith("data:image/jpeg")
        ? await pdf.embedJpg(bytes)
        : await pdf.embedPng(bytes);
      page.drawImage(img, { x: px, y: py, width: pw, height: ph });
    } else {
      const size = Math.max(8, ph * 0.7);
      page.drawText(overlay.value, { x: px, y: py + ph * 0.2, size, font, color: rgb(0.05, 0.1, 0.3) });
    }
  }
  return pdf.save();
}

export function pdfBytesToDataUrl(bytes: Uint8Array): string {
  return bytesToDataUrl(bytes, "application/pdf");
}
