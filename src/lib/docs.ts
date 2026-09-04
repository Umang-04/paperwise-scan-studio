import { dataUrlSize, uid } from "./format";
import { imagesToPdf, pdfBytesToDataUrl, renderPdf } from "./pdf";
import type { Doc, DocPage, DocSource } from "./types";

/** Builds a Doc (with a real PDF) from page images. */
export async function createDocFromImages(
  name: string,
  pages: DocPage[],
  source: DocSource = "scan",
): Promise<Doc> {
  const bytes = await imagesToPdf(pages.map((p) => p.image));
  const pdfData = pdfBytesToDataUrl(bytes);
  const now = Date.now();
  return {
    id: uid("doc"),
    name,
    createdAt: now,
    updatedAt: now,
    source,
    pages,
    pdfData,
    pageCount: pages.length,
    size: dataUrlSize(pdfData),
    folderId: null,
    favorite: false,
    trashed: false,
    tags: [],
  };
}

/** Builds a Doc from PDF bytes or a data URL, rendering page previews. */
export async function createDocFromPdf(
  name: string,
  input: string | Blob | Uint8Array,
  source: DocSource = "import",
): Promise<Doc> {
  const blob =
    input instanceof Uint8Array
      ? new Blob([new Uint8Array(input)], { type: "application/pdf" })
      : input;
  const pages = await renderPdf(blob, { scale: 1.2, quality: 0.72 });
  const pdfData =
    typeof blob === "string" ? blob : await blobToDataUrl(blob as Blob);
  const now = Date.now();
  return {
    id: uid("doc"),
    name,
    createdAt: now,
    updatedAt: now,
    source,
    pages,
    pdfData,
    pageCount: pages.length,
    size: dataUrlSize(pdfData),
    folderId: null,
    favorite: false,
    trashed: false,
    tags: [],
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the PDF"));
    reader.readAsDataURL(blob);
  });
}
