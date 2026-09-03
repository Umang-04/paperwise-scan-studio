/**
 * Generates a small realistic starter library the first time the app runs, so
 * the workspace is never an empty shell. Pages are drawn on a canvas (no
 * network assets) and turned into real PDFs by the same engine the app uses.
 */
import { imagesToPdf, pdfBytesToDataUrl } from "./pdf";
import { dataUrlSize, uid } from "./format";
import type { Doc } from "./types";

type Spec = {
  name: string;
  tags: string[];
  heading: string;
  subtitle: string;
  rows: [string, string][];
  note: string;
  daysAgo: number;
};

const SPECS: Spec[] = [
  {
    name: "Invoice · Northwind Studio · 2214",
    tags: ["invoice", "finance"],
    heading: "INVOICE #2214",
    subtitle: "Northwind Studio · 44 Harbour Lane, Bristol BS1 4RN",
    rows: [
      ["Brand identity refresh", "1,850.00"],
      ["Print-ready artwork (6 items)", "620.00"],
      ["Photography licence — 12 months", "340.00"],
      ["Subtotal", "2,810.00"],
      ["VAT @ 20%", "562.00"],
      ["Total due", "3,372.00"],
    ],
    note: "Payment terms: 14 days from issue. Bank transfer to acct 8846 2210.",
    daysAgo: 2,
  },
  {
    name: "Mutual NDA — Karvo Labs",
    tags: ["legal", "signed"],
    heading: "MUTUAL NON-DISCLOSURE AGREEMENT",
    subtitle: "Between Karvo Labs Pvt Ltd and the Recipient named below",
    rows: [
      ["1. Purpose", "Evaluation of a joint pilot"],
      ["2. Confidential information", "Technical, commercial, roadmap"],
      ["3. Term", "24 months from execution"],
      ["4. Permitted disclosure", "Employees on a need-to-know basis"],
      ["5. Governing law", "Republic of India"],
      ["6. Signatures", "Two counterparts"],
    ],
    note: "Executed electronically. Countersigned copy retained by both parties.",
    daysAgo: 9,
  },
  {
    name: "Receipt · Meridian Hardware",
    tags: ["receipt", "expenses"],
    heading: "SALES RECEIPT",
    subtitle: "Meridian Hardware · Till 3 · Ref MH-90412",
    rows: [
      ["Cordless drill 18V", "89.99"],
      ["Masonry bit set", "14.50"],
      ["Safety goggles", "7.25"],
      ["Card payment ····4417", "111.74"],
    ],
    note: "Returns accepted within 30 days with this receipt.",
    daysAgo: 21,
  },
];

function drawPage(spec: Spec, pageIndex: number, pageTotal: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1273;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#eef2f9";
  ctx.fillRect(0, 0, canvas.width, 150);
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(0, 146, canvas.width, 5);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText(spec.heading, 60, 78);
  ctx.fillStyle = "#4b5563";
  ctx.font = "17px Helvetica, Arial, sans-serif";
  ctx.fillText(spec.subtitle, 60, 116);

  let y = 235;
  ctx.font = "16px Helvetica, Arial, sans-serif";
  for (const [label, value] of spec.rows) {
    ctx.fillStyle = "#111827";
    ctx.fillText(label, 60, y);
    ctx.fillStyle = "#374151";
    const width = ctx.measureText(value).width;
    ctx.fillText(value, canvas.width - 60 - width, y);
    ctx.strokeStyle = "#e5e7eb";
    ctx.beginPath();
    ctx.moveTo(60, y + 16);
    ctx.lineTo(canvas.width - 60, y + 16);
    ctx.stroke();
    y += 52;
  }

  ctx.fillStyle = "#6b7280";
  ctx.font = "italic 15px Helvetica, Arial, sans-serif";
  ctx.fillText(spec.note, 60, y + 46);

  ctx.fillStyle = "#9ca3af";
  ctx.font = "13px Helvetica, Arial, sans-serif";
  ctx.fillText(`Page ${pageIndex + 1} of ${pageTotal}`, 60, canvas.height - 50);

  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function buildSampleLibrary(): Promise<Doc[]> {
  const docs: Doc[] = [];
  for (const spec of SPECS) {
    const total = spec.tags.includes("legal") ? 2 : 1;
    const images = Array.from({ length: total }, (_, i) => drawPage(spec, i, total));
    const bytes = await imagesToPdf(images);
    const pdfData = pdfBytesToDataUrl(bytes);
    const created = Date.now() - spec.daysAgo * 86_400_000;
    docs.push({
      id: uid("doc"),
      name: spec.name,
      createdAt: created,
      updatedAt: created,
      source: "sample",
      pages: images.map((image) => ({ id: uid("pg"), image, width: 900, height: 1273 })),
      pdfData,
      pageCount: images.length,
      size: dataUrlSize(pdfData),
      folderId: null,
      favorite: spec.tags.includes("invoice"),
      trashed: false,
      tags: spec.tags,
      signed: spec.tags.includes("signed"),
    });
  }
  return docs;
}
