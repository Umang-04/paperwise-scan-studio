import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Download,
  FileSignature,
  Loader2,
  RotateCw,
  ScanText,
  Star,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import {
  dataUrlToBlob,
  downloadBlob,
  formatBytes,
  formatDate,
  slugifyName,
} from "@/lib/format";
import { pdfBytesToDataUrl, rotatePdfPages } from "@/lib/pdf";
import { useLibrary } from "@/lib/store";

export const Route = createFileRoute("/app/editor/$docId")({
  head: () => ({
    meta: [
      { title: "Document editor — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Preview pages, rename, rotate, star, review extracted text and download any document in your PDFCreature library.",
      },
      { property: "og:title", content: "Document editor — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Preview, rotate, rename and export a document from your private library.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditorPage,
});

function EditorPage() {
  const { docId } = Route.useParams();
  const hydrated = useLibraryHydration();
  const navigate = useNavigate();

  const doc = useLibrary((s) => s.docs.find((d) => d.id === docId));
  const updateDoc = useLibrary((s) => s.updateDoc);
  const trashDoc = useLibrary((s) => s.trashDoc);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);

  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(doc?.name ?? "");

  if (!hydrated) {
    return (
      <p className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading document…
      </p>
    );
  }

  if (!doc) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-display text-xl font-semibold">Document not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been deleted, or it lives in a different browser.
        </p>
        <Button asChild className="mt-5">
          <Link to="/app/files">Back to library</Link>
        </Button>
      </div>
    );
  }

  const rotateAll = async () => {
    if (!doc.pdfData) return;
    setBusy(true);
    try {
      const bytes = await rotatePdfPages(doc.pdfData, 90);
      updateDoc(doc.id, { pdfData: pdfBytesToDataUrl(bytes) });
      toast.success("Rotated every page 90°");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Rotation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/app/files">
          <ArrowLeft className="size-4" /> Library
        </Link>
      </Button>

      <PageHeader
        eyebrow="Document"
        title={doc.name}
        description={`${doc.pageCount} page${doc.pageCount === 1 ? "" : "s"} · ${formatBytes(doc.size)} · created ${formatDate(doc.createdAt)}`}
        actions={
          <>
            <Button
              disabled={!doc.pdfData}
              onClick={() =>
                doc.pdfData &&
                downloadBlob(dataUrlToBlob(doc.pdfData), `${slugifyName(doc.name)}.pdf`)
              }
            >
              <Download className="size-4" /> Download
            </Button>
            <Button asChild variant="secondary">
              <Link to="/app/sign">
                <FileSignature className="size-4" /> Fill & sign
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/app/ocr">
                <ScanText className="size-4" /> OCR
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {doc.pages.map((page, i) => (
            <figure key={page.id} className="overflow-hidden rounded-xl border border-border bg-surface">
              <img src={page.image} alt={`Page ${i + 1}`} className="w-full object-cover" />
              <figcaption className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                Page {i + 1}
              </figcaption>
            </figure>
          ))}
          {doc.pages.length === 0 && (
            <p className="text-sm text-muted-foreground">No page previews stored for this document.</p>
          )}
        </div>

        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="space-y-1.5">
              <Label htmlFor="doc-name">Name</Label>
              <div className="flex gap-2">
                <Input id="doc-name" value={name} onChange={(e) => setName(e.target.value)} />
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (name.trim()) {
                      updateDoc(doc.id, { name: name.trim() });
                      toast.success("Renamed");
                    }
                  }}
                >
                  Save
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => toggleFavorite(doc.id)}>
                <Star className="size-4" /> {doc.favorite ? "Unstar" : "Star"}
              </Button>
              <Button variant="outline" size="sm" disabled={busy || !doc.pdfData} onClick={() => void rotateAll()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
                Rotate 90°
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  trashDoc(doc.id, true);
                  toast.success("Moved to trash");
                  void navigate({ to: "/app/files" });
                }}
              >
                <Trash2 className="size-4" /> Move to trash
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="capitalize">
                {doc.source}
              </Badge>
              {doc.ocrText && <Badge variant="outline">OCR</Badge>}
              {doc.signed && <Badge variant="outline">Signed</Badge>}
              {doc.tags.map((t) => (
                <Badge key={t} variant="secondary" className="capitalize">
                  {t}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
            <Label htmlFor="ocr-text">Extracted text</Label>
            <Textarea
              id="ocr-text"
              rows={12}
              value={doc.ocrText ?? ""}
              placeholder="No text yet — run this document through the OCR workspace."
              onChange={(e) => updateDoc(doc.id, { ocrText: e.target.value })}
              className="font-mono text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
