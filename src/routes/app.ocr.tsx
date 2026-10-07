import { createFileRoute } from "@tanstack/react-router";
import { Copy, Download, Loader2, ScanText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { FileDrop } from "@/components/file-drop";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { downloadText, fileToDataUrl, slugifyName } from "@/lib/format";
import { OCR_LANGUAGES, recogniseImages, type OcrProgress } from "@/lib/ocr";
import { useActiveDocs, useLibrary } from "@/lib/store";

export const Route = createFileRoute("/app/ocr")({
  head: () => ({
    meta: [
      { title: "OCR workspace — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Turn scans and images into editable, searchable text in 11 languages using on-device OCR. Copy or download the result.",
      },
      { property: "og:title", content: "OCR workspace — PDFCreature Docs" },
      {
        property: "og:description",
        content: "On-device OCR in 11 languages, with editable text output.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OcrPage,
});

function OcrPage() {
  useLibraryHydration();
  const docs = useActiveDocs();
  const settings = useLibrary((s) => s.settings);
  const updateDoc = useLibrary((s) => s.updateDoc);

  const [images, setImages] = useState<string[]>([]);
  const [sourceName, setSourceName] = useState("scan");
  const [docId, setDocId] = useState<string>("");
  const [lang, setLang] = useState(settings.ocrLang);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    if (!query.trim() || !text) return 0;
    return text.toLowerCase().split(query.trim().toLowerCase()).length - 1;
  }, [query, text]);

  const pickDoc = (id: string) => {
    setDocId(id);
    const doc = docs.find((d) => d.id === id);
    if (!doc) return;
    setImages(doc.pages.map((p) => p.image));
    setSourceName(doc.name);
    setText(doc.ocrText ?? "");
    setConfidence(null);
  };

  const onFiles = async (files: File[]) => {
    const list: string[] = [];
    for (const file of files) list.push(await fileToDataUrl(file));
    setImages(list);
    setSourceName(files[0]?.name ?? "images");
    setDocId("");
    setText("");
    setConfidence(null);
  };

  const run = async () => {
    if (!images.length) return;
    setBusy(true);
    setError(null);
    setProgress({ page: 1, total: images.length, status: "starting", progress: 0 });
    try {
      const out = await recogniseImages(images, lang, setProgress);
      setText(out.text);
      setConfidence(out.confidence);
      if (docId) updateDoc(docId, { ocrText: out.text, ocrLang: lang });
      toast.success("Text recognised");
    } catch (err) {
      const message = err instanceof Error ? err.message : "OCR failed";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="OCR"
        title="Extract text from scans"
        description="Recognition runs locally with a WebAssembly engine. The first run downloads a language model."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Use a saved document</Label>
            <Select value={docId} onValueChange={pickDoc}>
              <SelectTrigger>
                <SelectValue placeholder="Choose from your library" />
              </SelectTrigger>
              <SelectContent>
                {docs.length === 0 ? (
                  <SelectItem value="none" disabled>
                    No documents yet
                  </SelectItem>
                ) : (
                  docs.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <FileDrop
            accept="image/png,image/jpeg,image/webp"
            multiple
            label="…or add images"
            hint="One image per page"
            onFiles={(files) => void onFiles(files)}
            disabled={busy}
          />

          <div className="space-y-1.5">
            <Label>Language</Label>
            <Select value={lang} onValueChange={setLang}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OCR_LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button className="w-full" disabled={!images.length || busy} onClick={() => void run()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanText className="size-4" />}
            Recognise text
          </Button>

          {progress && (
            <div className="space-y-2 rounded-xl border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">
                Page {progress.page} of {progress.total} — {progress.status}
              </p>
              <Progress value={Math.round((progress.progress || 0) * 100)} />
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </p>
          )}

          {images.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {images.slice(0, 6).map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`Preview page ${i + 1}`}
                  className="aspect-[3/4] rounded-lg border border-border object-cover"
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold">Extracted text</h2>
            {confidence !== null && (
              <span className="text-xs text-muted-foreground">Confidence {confidence}%</span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search inside the text"
              className="pl-9"
            />
          </div>
          {query.trim() && (
            <p className="text-xs text-muted-foreground">
              {matches} match{matches === 1 ? "" : "es"}
            </p>
          )}

          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={18}
            placeholder="Recognised text appears here and can be edited."
            className="font-mono text-xs"
          />

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!text}
              onClick={() => {
                void navigator.clipboard.writeText(text);
                toast.success("Copied to clipboard");
              }}
            >
              <Copy className="size-4" /> Copy
            </Button>
            <Button
              variant="secondary"
              disabled={!text}
              onClick={() => downloadText(text, `${slugifyName(sourceName)}.txt`)}
            >
              <Download className="size-4" /> Download .txt
            </Button>
            {docId && (
              <Button
                variant="outline"
                disabled={!text}
                onClick={() => {
                  updateDoc(docId, { ocrText: text, ocrLang: lang });
                  toast.success("Saved to the document");
                }}
              >
                Save to document
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
