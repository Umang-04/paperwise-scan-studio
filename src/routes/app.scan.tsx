import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCw,
  Save,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FileDrop } from "@/components/file-drop";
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
import { Slider } from "@/components/ui/slider";
import { createDocFromImages } from "@/lib/docs";
import { fileToDataUrl, uid } from "@/lib/format";
import { FILTER_IDS, FILTER_LABELS, processImage } from "@/lib/image";
import { useLibrary } from "@/lib/store";
import type { DocPage, FilterId } from "@/lib/types";

export const Route = createFileRoute("/app/scan")({
  head: () => ({
    meta: [
      { title: "Scan a document — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Scan multi-page documents with your camera or from images, clean them up with document filters, then save as a PDF — all in your browser.",
      },
      { property: "og:title", content: "Scan a document — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Camera scanning, page filters and PDF export without uploading anything.",
      },
    ],
  }),
  component: ScanPage,
});

type RawPage = { id: string; src: string; rotation: number };

function ScanPage() {
  const navigate = useNavigate();
  const addDoc = useLibrary((s) => s.addDoc);
  const settings = useLibrary((s) => s.settings);

  const [pages, setPages] = useState<RawPage[]>([]);
  const [selected, setSelected] = useState(0);
  const [filter, setFilter] = useState<FilterId>(settings.defaultFilter);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(1);
  const [name, setName] = useState("Scan");
  const [saving, setSaving] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const current = pages[selected];

  useEffect(() => {
    let cancelled = false;
    if (!current) {
      setPreview(null);
      return;
    }
    void processImage(current.src, {
      filter,
      rotation: current.rotation,
      brightness,
      contrast,
      maxSize: 1200,
      quality: 0.8,
    })
      .then((out) => {
        if (!cancelled) setPreview(out.dataUrl);
      })
      .catch(() => {
        if (!cancelled) setPreview(current.src);
      });
    return () => {
      cancelled = true;
    };
  }, [current, filter, brightness, contrast]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const startCamera = async () => {
    setCameraError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser doesn't support camera capture. Upload images instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError("Camera permission was denied or no camera is available.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const src = canvas.toDataURL("image/jpeg", 0.92);
    setPages((prev) => {
      setSelected(prev.length);
      return [...prev, { id: uid("raw"), src, rotation: 0 }];
    });
    toast.success("Page captured");
  };

  const onFiles = async (files: File[]) => {
    const added: RawPage[] = [];
    for (const file of files) {
      added.push({ id: uid("raw"), src: await fileToDataUrl(file), rotation: 0 });
    }
    setPages((prev) => {
      setSelected(prev.length);
      return [...prev, ...added];
    });
  };

  const rotate = (id: string) =>
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p)));

  const remove = (id: string) =>
    setPages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      setSelected((s) => Math.max(0, Math.min(s, next.length - 1)));
      return next;
    });

  const move = (index: number, dir: -1 | 1) =>
    setPages((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      const a = next[index];
      const b = next[target];
      if (!a || !b) return prev;
      next[index] = b;
      next[target] = a;
      setSelected(target);
      return next;
    });

  const save = async () => {
    if (!pages.length) return;
    setSaving(true);
    try {
      const built: DocPage[] = [];
      for (const page of pages) {
        const out = await processImage(page.src, {
          filter,
          rotation: page.rotation,
          brightness,
          contrast,
          maxSize: 2000,
          quality: settings.jpegQuality,
        });
        built.push({ id: uid("pg"), image: out.dataUrl, width: out.width, height: out.height });
      }
      const doc = await createDocFromImages(name.trim() || "Scan", built, "scan");
      addDoc(doc);
      stopCamera();
      toast.success("Saved to your library");
      void navigate({ to: "/app/editor/$docId", params: { docId: doc.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not build the PDF");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Scanner"
        title="Scan a document"
        description="Capture pages with your camera or add images, tune the look, then save one PDF."
        actions={
          <Button disabled={!pages.length || saving} onClick={() => void save()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save PDF
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            {cameraOn ? (
              <div className="relative">
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full bg-black object-cover" />
                <div className="flex items-center justify-center gap-2 border-t border-border p-3">
                  <Button onClick={capture}>
                    <Camera className="size-4" /> Capture page
                  </Button>
                  <Button variant="secondary" onClick={stopCamera}>
                    <CameraOff className="size-4" /> Stop camera
                  </Button>
                </div>
              </div>
            ) : preview ? (
              <img src={preview} alt="Scan preview" className="w-full bg-black object-contain" />
            ) : (
              <div className="p-4">
                <FileDrop
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  label="Add images to scan"
                  hint="JPG, PNG or WebP — processed on this device"
                  onFiles={(files) => void onFiles(files)}
                />
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button variant="secondary" onClick={() => void startCamera()}>
                    <Camera className="size-4" /> Use camera
                  </Button>
                </div>
                {cameraError && (
                  <p className="mt-3 text-center text-xs text-destructive">{cameraError}</p>
                )}
              </div>
            )}
          </div>

          {pages.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => void startCamera()} disabled={cameraOn}>
                <Camera className="size-4" /> Add another page
              </Button>
              {current && (
                <>
                  <Button variant="outline" size="sm" onClick={() => rotate(current.id)}>
                    <RotateCw className="size-4" /> Rotate
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => move(selected, -1)}>
                    <ChevronLeft className="size-4" /> Move left
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => move(selected, 1)}>
                    Move right <ChevronRight className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => remove(current.id)}
                  >
                    <Trash2 className="size-4" /> Delete page
                  </Button>
                </>
              )}
            </div>
          )}

          {pages.length > 0 && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {pages.map((page, i) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => setSelected(i)}
                  className={`relative shrink-0 overflow-hidden rounded-xl border-2 ${
                    i === selected ? "border-primary" : "border-border"
                  }`}
                >
                  <img src={page.src} alt={`Page ${i + 1}`} className="h-28 w-20 object-cover" />
                  <span className="absolute bottom-1 right-1 rounded bg-background/80 px-1 text-[0.65rem]">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5 rounded-2xl border border-border bg-card p-5">
          <div className="space-y-1.5">
            <Label htmlFor="scan-name">Document name</Label>
            <Input id="scan-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Filter</Label>
            <Select value={filter} onValueChange={(v) => setFilter(v as FilterId)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTER_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {FILTER_LABELS[id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Brightness ({brightness})</Label>
            <Slider
              value={[brightness]}
              min={-60}
              max={60}
              step={2}
              onValueChange={([v]) => setBrightness(v ?? 0)}
            />
          </div>

          <div className="space-y-2">
            <Label>Contrast ({contrast.toFixed(2)}×)</Label>
            <Slider
              value={[contrast]}
              min={0.6}
              max={1.8}
              step={0.02}
              onValueChange={([v]) => setContrast(v ?? 1)}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Filters apply to every page in this scan. Crop by rotating and re-capturing closer —
            precise crop handles are on the roadmap.
          </p>
        </div>
      </div>
    </div>
  );
}
