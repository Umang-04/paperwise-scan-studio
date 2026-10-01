import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Check,
  Crop,
  Home,
  Image as ImageIcon,
  Loader2,
  Plus,
  QrCode,
  RotateCw,
  ScanLine,
  Trash2,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { detectDocumentQuad, FULL_QUAD, warpPerspective, type Quad } from "@/lib/crop";
import { createDocFromImages } from "@/lib/docs";
import { fileToDataUrl, uid } from "@/lib/format";
import { processImage } from "@/lib/image";
import { useLibrary } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { DocPage, FilterId } from "@/lib/types";

export const Route = createFileRoute("/app/scan")({
  head: () => ({
    meta: [
      { title: "Scan a document — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Full-screen document scanner: capture pages with your camera, auto-detect edges, crop and correct perspective, then save a multi-page PDF on your device.",
      },
      { property: "og:title", content: "Scan a document — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Camera scanning, edge detection, filters and PDF export without uploading anything.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ScanPage,
});

type ScanMode = "whiteboard" | "book" | "document" | "idcard" | "business";

const MODES: { id: ScanMode; label: string; filter: FilterId }[] = [
  { id: "whiteboard", label: "Whiteboard", filter: "blackwhite" },
  { id: "book", label: "Book", filter: "grayscale" },
  { id: "document", label: "Document", filter: "document" },
  { id: "idcard", label: "ID card", filter: "photo" },
  { id: "business", label: "Business card", filter: "photo" },
];

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "document", label: "Document" },
  { id: "grayscale", label: "Grayscale" },
  { id: "blackwhite", label: "Black & white" },
  { id: "photo", label: "Photo" },
];

type CameraState = "loading" | "live" | "denied" | "unsupported";

function ScanPage() {
  const navigate = useNavigate();
  const addDoc = useLibrary((s) => s.addDoc);
  const settings = useLibrary((s) => s.settings);

  const [mode, setMode] = useState<ScanMode>("document");
  const [cameraState, setCameraState] = useState<CameraState>("loading");
  const [autoCrop, setAutoCrop] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);

  const [pages, setPages] = useState<DocPage[]>([]);
  const [shot, setShot] = useState<string | null>(null);
  const [quad, setQuad] = useState<Quad>(FULL_QUAD);
  const [cropping, setCropping] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [filter, setFilter] = useState<FilterId>("document");
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(1);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("Scan");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cropRef = useRef<HTMLDivElement>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("unsupported");
      return;
    }
    setCameraState("loading");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      setTorchSupported(Boolean(caps?.torch));
      setCameraState("live");
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch (error) {
      const name_ = error instanceof DOMException ? error.name : "";
      setCameraState(name_ === "NotFoundError" || name_ === "OverconstrainedError" ? "unsupported" : "denied");
    }
  }, []);

  useEffect(() => {
    void startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  useEffect(() => {
    const m = MODES.find((x) => x.id === mode);
    if (m) setFilter(m.filter);
  }, [mode]);

  // Live preview of the current edit settings.
  useEffect(() => {
    if (!shot) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    void processImage(shot, { filter, rotation, brightness, contrast, maxSize: 1200, quality: 0.8 })
      .then((out) => {
        if (!cancelled) setPreview(out.dataUrl);
      })
      .catch(() => {
        if (!cancelled) setPreview(shot);
      });
    return () => {
      cancelled = true;
    };
  }, [shot, filter, rotation, brightness, contrast]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn((v) => !v);
    } catch {
      setTorchSupported(false);
      toast.error("This camera doesn't expose a flash control.");
    }
  };

  const beginEdit = async (src: string) => {
    setShot(src);
    setRotation(0);
    setBrightness(0);
    setContrast(1);
    setQuad(FULL_QUAD);
    if (autoCrop) {
      try {
        setQuad(await detectDocumentQuad(src));
        setCropping(true);
      } catch {
        setQuad(FULL_QUAD);
      }
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast.error("The camera isn't ready yet.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    await beginEdit(canvas.toDataURL("image/jpeg", 0.92));
  };

  const onImport = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    await beginEdit(await fileToDataUrl(file));
  };

  const scanQr = async () => {
    const Detector = (window as unknown as { BarcodeDetector?: new (o?: unknown) => { detect: (s: unknown) => Promise<{ rawValue: string }[]> } })
      .BarcodeDetector;
    if (!Detector || !videoRef.current || cameraState !== "live") {
      toast.error("QR scanning isn't supported in this browser.");
      return;
    }
    try {
      const detector = new Detector({ formats: ["qr_code"] });
      const found = await detector.detect(videoRef.current);
      if (found.length) toast.success(found[0]?.rawValue ?? "QR code detected");
      else toast.info("No QR code in view — hold the code steady and try again.");
    } catch {
      toast.error("QR scanning failed on this device.");
    }
  };

  const applyCrop = async () => {
    if (!shot) return;
    setBusy(true);
    try {
      const out = await warpPerspective(shot, quad, 0.9);
      setShot(out.dataUrl);
      setQuad(FULL_QUAD);
      setCropping(false);
    } catch {
      toast.error("Could not crop this image.");
    } finally {
      setBusy(false);
    }
  };

  const commitPage = async () => {
    if (!shot) return null;
    const out = await processImage(shot, {
      filter,
      rotation,
      brightness,
      contrast,
      maxSize: 2000,
      quality: settings.jpegQuality,
    });
    const page: DocPage = { id: uid("pg"), image: out.dataUrl, width: out.width, height: out.height };
    setPages((prev) => [...prev, page]);
    setShot(null);
    setCropping(false);
    return page;
  };

  const addAnother = async () => {
    setBusy(true);
    try {
      await commitPage();
      toast.success("Page added");
    } finally {
      setBusy(false);
    }
  };

  const savePdf = async () => {
    setSaving(true);
    try {
      const all = [...pages];
      if (shot) {
        const page = await commitPage();
        if (page) all.push(page);
      }
      if (!all.length) {
        toast.error("Capture a page first.");
        return;
      }
      const doc = await createDocFromImages(name.trim() || "Scan", all, "scan");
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

  const dragCorner = (index: number) => (event: React.PointerEvent) => {
    event.preventDefault();
    const box = cropRef.current?.getBoundingClientRect();
    if (!box) return;
    const move = (e: PointerEvent) => {
      const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
      const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
      setQuad((prev) => {
        const next = [...prev] as Quad;
        next[index] = { x, y };
        return next;
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const polygon = quad.map((p) => `${(p.x * 100).toFixed(2)}% ${(p.y * 100).toFixed(2)}%`).join(", ");

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-camera text-camera-foreground">
      {/* TOP BAR */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 bg-camera px-3">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="rounded-full text-camera-foreground hover:bg-camera-panel"
        >
          <Link to="/app" aria-label="Back to dashboard">
            <Home className="size-5" />
          </Link>
        </Button>
        <span className="flex items-center gap-2">
          <BrandMark className="size-6" />
          <span className="font-display text-sm font-semibold tracking-tight">PDFCreature</span>
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Scan a QR code"
          className="rounded-full text-camera-foreground hover:bg-camera-panel"
          onClick={() => void scanQr()}
        >
          <QrCode className="size-5" />
        </Button>
      </header>

      {/* CAMERA / EDIT AREA */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-camera">
        {shot ? (
          <div ref={cropRef} className="relative flex h-full w-full items-center justify-center">
            <img
              src={cropping ? shot : (preview ?? shot)}
              alt="Captured page"
              className="max-h-full max-w-full object-contain"
            />
            {cropping && (
              <>
                <div
                  className="pointer-events-none absolute inset-0 bg-primary/15"
                  style={{ clipPath: `polygon(${polygon})` }}
                />
                {quad.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Crop corner ${i + 1}`}
                    onPointerDown={dragCorner(i)}
                    className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-camera-panel/80 touch-none"
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  />
                ))}
              </>
            )}
          </div>
        ) : cameraState === "live" ? (
          <>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-6 rounded-2xl border border-camera-foreground/25" />
          </>
        ) : cameraState === "loading" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-camera-foreground/70">
            <Loader2 className="size-6 animate-spin" />
            Starting the camera…
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
            <ScanLine className="size-9 text-camera-foreground/50" />
            <p className="max-w-xs text-base font-medium text-camera-foreground/90">
              {cameraState === "unsupported"
                ? "No camera is available on this device. Import an image instead."
                : "Go to system settings to allow access to camera."}
            </p>
            <Button size="lg" className="h-12 rounded-full px-8 text-base" onClick={() => void startCamera()}>
              Open Settings
            </Button>
            <Button
              variant="ghost"
              className="text-camera-foreground/70 hover:bg-camera-panel"
              onClick={() => fileRef.current?.click()}
            >
              <ImageIcon className="size-4" /> Import an image
            </Button>
          </div>
        )}
      </div>

      {/* BOTTOM PANEL */}
      <div className="shrink-0 bg-camera-panel pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {shot ? (
          <div className="space-y-3 px-4">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    filter === f.id
                      ? "bg-accent text-accent-foreground"
                      : "bg-camera text-camera-foreground/70",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[0.7rem] text-camera-foreground/70">Brightness ({brightness})</Label>
                <Slider value={[brightness]} min={-60} max={60} step={2} onValueChange={([v]) => setBrightness(v ?? 0)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[0.7rem] text-camera-foreground/70">
                  Contrast ({contrast.toFixed(2)}×)
                </Label>
                <Slider value={[contrast]} min={0.6} max={1.8} step={0.02} onValueChange={([v]) => setContrast(v ?? 1)} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={cropping ? "default" : "secondary"}
                onClick={() => setCropping((v) => !v)}
              >
                <Crop className="size-4" /> {cropping ? "Cancel crop" : "Crop"}
              </Button>
              {cropping && (
                <>
                  <Button size="sm" onClick={() => void applyCrop()} disabled={busy}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Apply
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void detectDocumentQuad(shot).then(setQuad).catch(() => undefined)}
                  >
                    Auto detect
                  </Button>
                </>
              )}
              <Button size="sm" variant="secondary" onClick={() => setRotation((r) => (r + 90) % 360)}>
                <RotateCw className="size-4" /> Rotate
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  setShot(null);
                  setCropping(false);
                }}
              >
                <Trash2 className="size-4" /> Discard
              </Button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <Label htmlFor="scan-name" className="text-[0.7rem] text-camera-foreground/70">
                  Document name
                </Label>
                <Input id="scan-name" value={name} onChange={(e) => setName(e.target.value)} className="h-10" />
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" className="h-10" disabled={busy} onClick={() => void addAnother()}>
                  <Plus className="size-4" /> Add page
                </Button>
                <Button className="h-10" disabled={saving} onClick={() => void savePdf()}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                  Save PDF ({pages.length + 1})
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-2 overflow-x-auto px-4 pb-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    mode === m.id
                      ? "bg-accent text-accent-foreground"
                      : "bg-camera text-camera-foreground/70",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-5 items-center gap-2 px-5 pb-1">
              <button
                type="button"
                aria-label="Import an image"
                onClick={() => fileRef.current?.click()}
                className="mx-auto grid size-11 place-items-center rounded-xl bg-camera text-camera-foreground/80"
              >
                <ImageIcon className="size-5" />
              </button>
              <button
                type="button"
                aria-pressed={autoCrop}
                aria-label="Auto document detection"
                onClick={() => setAutoCrop((v) => !v)}
                className={cn(
                  "mx-auto grid size-11 place-items-center rounded-xl transition-colors",
                  autoCrop ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/80",
                )}
              >
                <Crop className="size-5" />
              </button>
              <button
                type="button"
                aria-label="Capture page"
                disabled={cameraState !== "live"}
                onClick={() => void capture()}
                className="mx-auto grid size-[4.5rem] place-items-center rounded-full border-4 border-camera-foreground/80 disabled:opacity-40"
              >
                <span className="size-14 rounded-full bg-primary" />
              </button>
              <button
                type="button"
                aria-label={torchOn ? "Turn flash off" : "Turn flash on"}
                disabled={!torchSupported}
                onClick={() => void toggleTorch()}
                className={cn(
                  "mx-auto grid size-11 place-items-center rounded-xl transition-colors disabled:opacity-40",
                  torchOn ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/80",
                )}
              >
                {torchOn ? <Zap className="size-5" /> : <ZapOff className="size-5" />}
              </button>
              <button
                type="button"
                aria-label={pages.length ? "Review captured pages" : "No pages captured yet"}
                onClick={() => {
                  if (pages.length) void savePdf();
                }}
                className="relative mx-auto grid size-11 place-items-center overflow-hidden rounded-xl border border-camera-foreground/20 bg-camera"
              >
                {pages.length ? (
                  <>
                    <img
                      src={pages[pages.length - 1]?.image}
                      alt="Last captured page"
                      className="size-full object-cover"
                    />
                    <span className="absolute bottom-0 right-0 rounded-tl bg-accent px-1 text-[0.6rem] font-bold text-accent-foreground">
                      {pages.length}
                    </span>
                  </>
                ) : (
                  <X className="size-4 text-camera-foreground/40" />
                )}
              </button>
            </div>
          </>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          void onImport(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
