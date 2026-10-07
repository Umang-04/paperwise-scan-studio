import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowLeft, Download, Loader2, Play, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FileDrop } from "@/components/file-drop";
import { BrandLockup } from "@/components/brand";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createDocFromPdf } from "@/lib/docs";
import { downloadBlob, downloadText, formatBytes, slugifyName } from "@/lib/format";
import {
  addPageNumbers,
  compressPdf,
  extractPages,
  extractPdfText,
  imagesToPdf,
  mergePdfs,
  parsePageRanges,
  pdfPageCount,
  readPdfMetadata,
  removePages,
  renderPdf,
  reorderPdf,
  rotatePdfPages,
  watermarkPdf,
  writePdfMetadata,
} from "@/lib/pdf";
import { useLibrary } from "@/lib/store";
import { TOOLS, toolBySlug } from "@/lib/tools";
import { fileToDataUrl } from "@/lib/format";

export const Route = createFileRoute("/app/tools/$slug")({
  loader: ({ params }) => {
    const tool = toolBySlug(params.slug);
    if (!tool) throw notFound();
    return { tool };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Tool unavailable — PDFCreature Docs" }, { name: "robots", content: "noindex" }],
      };
    }
    const { tool } = loaderData;
    return {
      meta: [
        { title: `${tool.name} — PDFCreature Docs` },
        { name: "description", content: tool.description },
        { property: "og:title", content: `${tool.name} — PDFCreature Docs` },
        { property: "og:description", content: tool.description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: ToolPage,
});

type Result =
  | { kind: "pdf"; bytes: Uint8Array; name: string }
  | { kind: "text"; text: string; name: string }
  | { kind: "images"; images: string[]; name: string };

function ToolPage() {
  const { tool } = Route.useLoaderData();
  const addDoc = useLibrary((s) => s.addDoc);

  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [range, setRange] = useState("1-1");
  const [angle, setAngle] = useState("90");
  const [watermark, setWatermark] = useState("CONFIDENTIAL");
  const [quality, setQuality] = useState("0.6");
  const [prefix, setPrefix] = useState("");
  const [meta, setMeta] = useState({ title: "", author: "", subject: "", keywords: "" });

  const onFiles = async (list: File[]) => {
    setFiles(list);
    setResult(null);
    if (list[0] && tool.accept === "application/pdf") {
      try {
        const count = await pdfPageCount(list[0]);
        setRange(`1-${count}`);
        if (tool.slug === "pdf-metadata") {
          const existing = await readPdfMetadata(list[0]);
          setMeta({
            title: existing.title ?? "",
            author: existing.author ?? "",
            subject: existing.subject ?? "",
            keywords: existing.keywords ?? "",
          });
        }
      } catch {
        toast.error("That file could not be read as a PDF.");
      }
    }
  };

  const run = async () => {
    const inputFile = files[0];
    if (!inputFile) return;
    setBusy(true);
    setResult(null);
    setProgress(null);
    try {
      const base = slugifyName(inputFile.name || "document");
      switch (tool.slug) {
        case "merge-pdf": {
          if (files.length < 2) throw new Error("Pick at least two PDFs to merge.");
          setResult({ kind: "pdf", bytes: await mergePdfs(files), name: `${base}-merged` });
          break;
        }
        case "split-pdf": {
          const total = await pdfPageCount(inputFile);
          const indices = parsePageRanges(range, total);
          setResult({ kind: "pdf", bytes: await extractPages(inputFile, indices), name: `${base}-pages` });
          break;
        }
        case "extract-pages": {
          const total = await pdfPageCount(inputFile);
          const indices = parsePageRanges(range, total);
          setResult({ kind: "pdf", bytes: await extractPages(inputFile, indices), name: `${base}-pages` });
          break;
        }
        case "remove-pages": {
          const total = await pdfPageCount(inputFile);
          const indices = parsePageRanges(range, total);
          setResult({ kind: "pdf", bytes: await removePages(inputFile, indices), name: `${base}-trimmed` });
          break;
        }
        case "reverse-pdf": {
          const total = await pdfPageCount(inputFile);
          const order = Array.from({ length: total }, (_, i) => total - 1 - i);
          setResult({ kind: "pdf", bytes: await reorderPdf(inputFile, order), name: `${base}-reversed` });
          break;
        }
        case "rotate-pdf": {
          setResult({
            kind: "pdf",
            bytes: await rotatePdfPages(inputFile, parseInt(angle, 10) || 90),
            name: `${base}-rotated`,
          });
          break;
        }
        case "jpg-to-pdf":
        case "images-to-pdf": {
          const images: string[] = [];
          for (const file of files) {
            if (file.type === "image/webp") {
              const { processImage } = await import("@/lib/image");
              images.push((await processImage(await fileToDataUrl(file), {
                filter: "original", rotation: 0, brightness: 0, contrast: 1, maxSize: 4096, quality: 0.95,
              })).dataUrl);
            } else {
              images.push(await fileToDataUrl(file));
            }
          }
          setResult({ kind: "pdf", bytes: await imagesToPdf(images), name: `${base}-images` });
          break;
        }
        case "pdf-to-jpg": {
          const pages = await renderPdf(inputFile, {
            scale: 2,
            quality: 0.92,
            onProgress: (done, total) => setProgress(`Rendering page ${done} of ${total}…`),
          });
          const { processImage } = await import("@/lib/image");
          const images: string[] = [];
          for (const page of pages) {
            const converted = await processImage(page.image, {
              filter: "original", rotation: 0, brightness: 0, contrast: 1, maxSize: 4096, quality: 0.92,
            });
            images.push(converted.dataUrl);
          }
          setResult({ kind: "images", images, name: base });
          break;
        }
        case "pdf-to-text": {
          const text = await extractPdfText(inputFile);
          if (!text.replace(/--- Page \d+ ---/g, "").trim()) {
            throw new Error("This PDF has no text layer — run it through OCR instead.");
          }
          setResult({ kind: "text", text, name: base });
          break;
        }
        case "compress-pdf": {
          const bytes = await compressPdf(inputFile, parseFloat(quality) || 0.6, (done, total) =>
            setProgress(`Re-encoding page ${done} of ${total}…`),
          );
          setResult({ kind: "pdf", bytes, name: `${base}-compressed` });
          break;
        }
        case "page-numbers": {
          const bytes = await addPageNumbers(inputFile, prefix ? { prefix } : {});
          setResult({ kind: "pdf", bytes, name: `${base}-numbered` });
          break;
        }
        case "watermark-pdf": {
          if (!watermark.trim()) throw new Error("Enter the watermark text.");
          setResult({
            kind: "pdf",
            bytes: await watermarkPdf(inputFile, watermark.trim()),
            name: `${base}-watermarked`,
          });
          break;
        }
        case "pdf-metadata": {
          setResult({
            kind: "pdf",
            bytes: await writePdfMetadata(inputFile, meta),
            name: `${base}-metadata`,
          });
          break;
        }
        default:
          throw new Error("This tool needs server-side processing that isn't configured yet.");
      }
      toast.success("Done");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Processing failed");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const saveToLibrary = async () => {
    if (result?.kind !== "pdf") return;
    setBusy(true);
    try {
      const doc = await createDocFromPdf(result.name, result.bytes, "tool");
      addDoc(doc);
      toast.success("Saved to your library");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/app/tools">
          <ArrowLeft className="size-4" /> All tools
        </Link>
      </Button>

      <Link to="/app/scan" aria-label="PDFCreature" className="mb-5 inline-flex">
        <BrandLockup />
      </Link>

      <PageHeader eyebrow="PDF tool" title={tool.name} description={tool.description} />

      {tool.serverRequired && (
        <div className="mb-5 border-l-2 border-primary bg-surface-2 px-4 py-3 text-sm">
          <p className="font-semibold">Configuration required</p>
          <p className="mt-1 text-muted-foreground">Password protection is not available in the current PDF engine. Your file is not changed or uploaded.</p>
        </div>
      )}

      {!tool.serverRequired ? <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <FileDrop
            accept={tool.accept}
            multiple={tool.inputs === "many"}
            label={tool.inputs === "many" ? "Add one or more files" : "Add a file"}
            hint={tool.accept === "application/pdf" ? "PDF only" : "JPG, PNG or WebP"}
            onFiles={(list) => void onFiles(list)}
            disabled={busy}
          />

          {files.length > 0 && (
            <ul className="space-y-2">
              {files.map((file) => (
                <li
                  key={file.name + file.size}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-sm"
                >
                  <span className="truncate">{file.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {result && (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-success">Processing complete</p>
              {result.kind === "pdf" && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Output size: {formatBytes(result.bytes.byteLength)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() =>
                        downloadBlob(
                          new Blob([new Uint8Array(result.bytes)], { type: "application/pdf" }),
                          `${result.name}.pdf`,
                        )
                      }
                    >
                      <Download className="size-4" /> Download PDF
                    </Button>
                    <Button variant="secondary" disabled={busy} onClick={() => void saveToLibrary()}>
                      <Save className="size-4" /> Save to library
                    </Button>
                  </div>
                </>
              )}
              {result.kind === "text" && (
                <>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-xs">
                    {result.text.slice(0, 4000)}
                  </pre>
                  <Button onClick={() => downloadText(result.text, `${result.name}.txt`)}>
                    <Download className="size-4" /> Download .txt
                  </Button>
                </>
              )}
              {result.kind === "images" && (
                <>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {result.images.map((src, i) => (
                      <a
                        key={i}
                        href={src}
                        download={`${result.name}-${i + 1}.jpg`}
                        className="overflow-hidden rounded-lg border border-border"
                      >
                        <img src={src} alt={`Page ${i + 1}`} className="aspect-[3/4] object-cover" />
                      </a>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Click any page to download it as an image.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        <div className="space-y-5 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-base font-semibold">Options</h2>

          {(tool.slug === "split-pdf" || tool.slug === "extract-pages" || tool.slug === "remove-pages") && (
            <div className="space-y-1.5">
              <Label htmlFor="range">Pages</Label>
              <Input id="range" value={range} onChange={(e) => setRange(e.target.value)} />
              <p className="text-xs text-muted-foreground">Example: 1-3, 5, 8-</p>
            </div>
          )}

          {tool.slug === "rotate-pdf" && (
            <div className="space-y-1.5">
              <Label htmlFor="angle">Angle (degrees)</Label>
              <Input id="angle" value={angle} onChange={(e) => setAngle(e.target.value)} />
            </div>
          )}

          {tool.slug === "watermark-pdf" && (
            <div className="space-y-1.5">
              <Label htmlFor="wm">Watermark text</Label>
              <Input id="wm" value={watermark} onChange={(e) => setWatermark(e.target.value)} />
            </div>
          )}

          {tool.slug === "compress-pdf" && (
            <div className="space-y-1.5">
              <Label htmlFor="q">JPEG quality (0.3 – 0.9)</Label>
              <Input id="q" value={quality} onChange={(e) => setQuality(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                Pages are re-encoded as images, so text stops being selectable.
              </p>
            </div>
          )}

          {tool.slug === "page-numbers" && (
            <div className="space-y-1.5">
              <Label htmlFor="prefix">Prefix (optional)</Label>
              <Input
                id="prefix"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="Page "
              />
            </div>
          )}

          {tool.slug === "pdf-metadata" && (
            <div className="space-y-3">
              {(["title", "author", "subject", "keywords"] as const).map((key) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={key} className="capitalize">
                    {key}
                  </Label>
                  <Input
                    id={key}
                    value={meta[key]}
                    onChange={(e) => setMeta((m) => ({ ...m, [key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          )}

          {["merge-pdf", "reverse-pdf", "jpg-to-pdf", "images-to-pdf", "pdf-to-jpg", "pdf-to-text"].includes(
            tool.slug,
          ) && (
            <p className="text-sm text-muted-foreground">
              No options needed — add your file{tool.inputs === "many" ? "s" : ""} and run the tool.
            </p>
          )}

          <Button className="w-full" disabled={!files.length || busy || Boolean(tool.serverRequired)} onClick={() => void run()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            Run {tool.name}
          </Button>
          {progress && <p className="text-center text-xs text-muted-foreground">{progress}</p>}

          {!tool.serverRequired && <div className="rounded-xl border border-border bg-surface-2 p-3 text-xs text-muted-foreground">
            Processing happens on this device. The original file remains unchanged.
          </div>}
        </div>
      </div> : null}

      <div className="mt-10">
        <h2 className="mb-3 font-display text-base font-semibold">Other tools</h2>
        <div className="flex flex-wrap gap-2">
          {TOOLS.filter((t) => t.slug !== tool.slug).map((t) => (
            <Button key={t.slug} asChild variant="outline" size="sm">
              <Link to="/app/tools/$slug" params={{ slug: t.slug }}>
                {t.name}
              </Link>
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
