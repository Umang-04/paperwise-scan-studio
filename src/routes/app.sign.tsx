import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eraser, Loader2, PenLine, Plus, Save, Trash2, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { createDocFromPdf } from "@/lib/docs";
import { fileToDataUrl, formatDate, uid } from "@/lib/format";
import { applyOverlays, type Overlay } from "@/lib/pdf";
import { useActiveDocs, useLibrary } from "@/lib/store";

export const Route = createFileRoute("/app/sign")({
  head: () => ({
    meta: [
      { title: "Fill & sign — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Draw a signature, add initials, dates and text boxes, drag them onto the page and stamp them into your PDF — entirely on your device.",
      },
      { property: "og:title", content: "Fill & sign — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Draw a signature and place text, initials and dates onto any PDF page.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignPage,
});

type Placed = {
  id: string;
  kind: "text" | "image";
  value: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

function SignPage() {
  const hydrated = useLibraryHydration();
  const docs = useActiveDocs();
  const addDoc = useLibrary((s) => s.addDoc);
  const navigate = useNavigate();

  const [docId, setDocId] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [items, setItems] = useState<Placed[]>([]);
  const [textValue, setTextValue] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [resizeId, setResizeId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const doc = docs.find((d) => d.id === docId);
  const page = doc?.pages[pageIndex];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f172a";
  }, []);

  const pointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignature(null);
  };

  const captureSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSignature(canvas.toDataURL("image/png"));
    toast.success("Signature ready to place");
  };

  const place = (kind: "text" | "image", value: string, w: number, h: number) => {
    if (!doc) {
      toast.error("Pick a document first.");
      return;
    }
    setItems((prev) => [
      ...prev,
      { id: uid("ov"), kind, value, page: pageIndex, x: 0.1, y: 0.75, w, h },
    ]);
  };

  const onStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || (!dragId && !resizeId)) return;
    const rect = stage.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setItems((prev) =>
      prev.map((item) => {
        if (dragId === item.id) {
          return {
            ...item,
            x: Math.min(0.98, Math.max(0, nx - item.w / 2)),
            y: Math.min(0.98, Math.max(0, ny - item.h / 2)),
          };
        }
        if (resizeId === item.id) {
          return {
            ...item,
            w: Math.min(0.9, Math.max(0.05, nx - item.x)),
            h: Math.min(0.5, Math.max(0.02, ny - item.y)),
          };
        }
        return item;
      }),
    );
  };

  const save = async () => {
    if (!doc?.pdfData) {
      toast.error("This document has no PDF to stamp.");
      return;
    }
    if (!items.length) {
      toast.error("Add at least one signature or text box.");
      return;
    }
    setBusy(true);
    try {
      const overlays: Overlay[] = items.map((i) => ({
        page: i.page,
        x: i.x,
        y: i.y,
        w: i.w,
        h: i.h,
        kind: i.kind,
        value: i.value,
      }));
      const bytes = await applyOverlays(doc.pdfData, overlays);
      const signed = await createDocFromPdf(`${doc.name} (signed)`, bytes, "tool");
      addDoc({ ...signed, signed: true });
      toast.success("Signed copy saved to your library");
      void navigate({ to: "/app/editor/$docId", params: { docId: signed.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not stamp the PDF");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Fill & sign"
        title="Sign a document"
        description="Draw your signature, drop text, initials or the date onto the page, then stamp a signed copy."
        actions={
          <Button disabled={busy || !doc} onClick={() => void save()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save signed copy
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Document</Label>
              <Select
                value={docId}
                onValueChange={(v) => {
                  setDocId(v);
                  setPageIndex(0);
                  setItems([]);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={hydrated ? "Choose a document" : "Loading…"} />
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
            {doc && doc.pages.length > 1 && (
              <div className="space-y-1.5">
                <Label>Page</Label>
                <Select value={String(pageIndex)} onValueChange={(v) => setPageIndex(Number(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {doc.pages.map((_, i) => (
                      <SelectItem key={i} value={String(i)}>
                        Page {i + 1}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div
            ref={stageRef}
            onPointerMove={onStageMove}
            onPointerUp={() => {
              setDragId(null);
              setResizeId(null);
            }}
            className="relative select-none overflow-hidden rounded-2xl border border-border bg-surface"
          >
            {page ? (
              <img src={page.image} alt={`Page ${pageIndex + 1}`} className="w-full" draggable={false} />
            ) : (
              <div className="flex aspect-[3/4] items-center justify-center text-sm text-muted-foreground">
                Pick a document to see its pages here.
              </div>
            )}

            {items
              .filter((i) => i.page === pageIndex)
              .map((item) => (
                <div
                  key={item.id}
                  onPointerDown={() => setDragId(item.id)}
                  style={{
                    left: `${item.x * 100}%`,
                    top: `${item.y * 100}%`,
                    width: `${item.w * 100}%`,
                    height: `${item.h * 100}%`,
                  }}
                  className="absolute cursor-move rounded border border-primary/70 bg-primary/10"
                >
                  {item.kind === "image" ? (
                    <img src={item.value} alt="Signature" className="size-full object-contain" />
                  ) : (
                    <span className="flex size-full items-center justify-center overflow-hidden px-1 text-[0.7rem] font-medium text-foreground">
                      {item.value}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Remove element"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setItems((prev) => prev.filter((p) => p.id !== item.id))}
                    className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-destructive text-[0.6rem] text-destructive-foreground"
                  >
                    ×
                  </button>
                  <span
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setResizeId(item.id);
                    }}
                    className="absolute -bottom-1.5 -right-1.5 size-3 cursor-se-resize rounded-full bg-primary"
                  />
                </div>
              ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Drag any element to move it; drag the corner dot to resize.
          </p>
        </div>

        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <PenLine className="size-4 text-primary" /> Draw your signature
            </h2>
            <canvas
              ref={canvasRef}
              width={520}
              height={200}
              onPointerDown={(e) => {
                drawing.current = true;
                const ctx = canvasRef.current?.getContext("2d");
                const p = pointer(e);
                ctx?.beginPath();
                ctx?.moveTo(p.x, p.y);
              }}
              onPointerMove={(e) => {
                if (!drawing.current) return;
                const ctx = canvasRef.current?.getContext("2d");
                const p = pointer(e);
                ctx?.lineTo(p.x, p.y);
                ctx?.stroke();
              }}
              onPointerUp={() => {
                drawing.current = false;
              }}
              onPointerLeave={() => {
                drawing.current = false;
              }}
              className="w-full touch-none rounded-xl border border-border bg-white"
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={captureSignature}>
                Use signature
              </Button>
              <Button size="sm" variant="ghost" onClick={clearSignature}>
                <Eraser className="size-4" /> Clear
              </Button>
              <Button
                size="sm"
                disabled={!signature}
                onClick={() => signature && place("image", signature, 0.28, 0.08)}
              >
                <Plus className="size-4" /> Place on page
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sig-upload">…or upload a signature image</Label>
              <Input
                id="sig-upload"
                type="file"
                accept="image/png,image/jpeg"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const data = await fileToDataUrl(file);
                  setSignature(data);
                  place("image", data, 0.28, 0.08);
                }}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <Type className="size-4 text-primary" /> Text, initials & date
            </h2>
            <div className="flex gap-2">
              <Input
                value={textValue}
                onChange={(e) => setTextValue(e.target.value)}
                placeholder="Type text to place"
              />
              <Button
                variant="secondary"
                onClick={() => {
                  if (!textValue.trim()) return;
                  place("text", textValue.trim(), 0.3, 0.035);
                  setTextValue("");
                }}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => place("text", formatDate(Date.now()), 0.2, 0.03)}
              >
                Add today's date
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => place("text", "AB", 0.08, 0.04)}
              >
                Add initials
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setItems([])}
              >
                <Trash2 className="size-4" /> Clear all
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
