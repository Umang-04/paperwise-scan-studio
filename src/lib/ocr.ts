/** Browser OCR via tesseract.js (WASM). Loaded lazily on first use. */
export const OCR_LANGUAGES: { code: string; label: string }[] = [
  { code: "eng", label: "English" },
  { code: "hin", label: "Hindi" },
  { code: "spa", label: "Spanish" },
  { code: "fra", label: "French" },
  { code: "deu", label: "German" },
  { code: "por", label: "Portuguese" },
  { code: "ita", label: "Italian" },
  { code: "nld", label: "Dutch" },
  { code: "ara", label: "Arabic" },
  { code: "jpn", label: "Japanese" },
  { code: "chi_sim", label: "Chinese (simplified)" },
];

export type OcrProgress = {
  page: number;
  total: number;
  status: string;
  progress: number;
};

export async function recogniseImages(
  images: string[],
  lang: string,
  onProgress?: (p: OcrProgress) => void,
): Promise<{ text: string; confidence: number }> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(lang, 1, {
    logger: (m: { status: string; progress: number }) =>
      onProgress?.({ page: 0, total: images.length, status: m.status, progress: m.progress }),
  });
  const parts: string[] = [];
  let confidenceSum = 0;
  try {
    for (let i = 0; i < images.length; i += 1) {
      onProgress?.({ page: i + 1, total: images.length, status: "recognizing text", progress: 0 });
      const image = images[i];
      if (!image) continue;
      const { data } = await worker.recognize(image);
      confidenceSum += data.confidence ?? 0;
      parts.push(`--- Page ${i + 1} ---\n${(data.text ?? "").trim()}`);
    }
  } finally {
    await worker.terminate();
  }
  return {
    text: parts.join("\n\n"),
    confidence: images.length ? Math.round(confidenceSum / images.length) : 0,
  };
}
