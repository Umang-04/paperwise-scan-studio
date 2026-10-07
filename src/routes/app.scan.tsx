import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileCheck2,
  Home,
  Image as ImageIcon,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  SwitchCamera,
  Trash2,
  Undo2,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uid } from "@/lib/format";
import { useActiveDocs, useLibrary } from "@/lib/store";
import type { Doc, FilterId } from "@/lib/types";
import { cn } from "@/lib/utils";
// Type-only import: the crop/PDF/image modules are loaded on demand.
import type { Quad } from "@/lib/crop";

export const Route = createFileRoute("/app/scan")({
  head: () => ({
    meta: [
      { title: "Scan a document — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Full-screen document scanner: capture pages with your camera, crop and straighten them, then save a multi-page PDF on your device.",
      },
      { property: "og:title", content: "Scan a document — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Camera scanning, real cropping and PDF export without uploading anything.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ScanPage,
});

type ScanMode = "whiteboard" | "book" | "document" | "idcard" | "business";

/** Modes change the framing guide, edge detection default and file name. */
const MODES: { id: ScanMode; label: string; aspect: number; autoDetect: boolean; name: string }[] = [
  { id: "whiteboard", label: "Whiteboard", aspect: 16 / 10, autoDetect: true, name: "Whiteboard" },
  { id: "book", label: "Book", aspect: 4 / 3, autoDetect: false, name: "Book pages" },
  { id: "document", label: "Document", aspect: 1 / 1.414, autoDetect: true, name: "Scan" },
  { id: "idcard", label: "ID card", aspect: 85.6 / 54, autoDetect: true, name: "ID card" },
  { id: "business", label: "Business card", aspect: 85 / 55, autoDetect: true, name: "Business card" },
];

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "grayscale", label: "Grayscale" },
  { id: "blackwhite", label: "Black & white" },
  { id: "document", label: "Enhance" },
];

const FULL: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

type CameraState = "loading" | "live" | "denied" | "unavailable" | "error";
type Page = { id: string; src: string; filter: FilterId };
type View = "camera" | "review" | "crop" | "complete";

function revoke(src: string | undefined) {
  if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
}

function ScanPage() {
  const navigate = useNavigate();
  const addDoc = useLibrary((s) => s.addDoc);
  const jpegQuality = useLibrary((s) => s.settings.jpegQuality);
  const docs = useActiveDocs();
  const recentDoc = docs[0];

  const [mode, setMode] = useState<ScanMode>("document");
  const [autoDetect, setAutoDetect] = useState(true);
  const [cameraState, setCameraState] = useState<CameraState>("loading");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [torchOn, setTorchOn] = useState(false);

  const [pages, setPages] = useState<Page[]>([]);
  const [current, setCurrent] = useState(0);
  const [view, setView] = useState<View>("camera");
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null);
  const [quad, setQuad] = useState<Quad>(FULL);
  const [busy, setBusy] = useState<string | null>(null);
  const [filterPreview, setFilterPreview] = useState<string | null>(null);
  const [name, setName] = useState("Scan");
  const [createdDoc, setCreatedDoc] = useState<Doc | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgBox, setImgBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const pagesRef = useRef<Page[]>([]);
  pagesRef.current = pages;

  const modeMeta = MODES.find((m) => m.id === mode) ?? { id: "document", label: "Document", aspect: 1 / 1.414, autoDetect: true, name: "Scan" };
  const page = pages[current];

  // ---------- Camera ----------
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(
    async (facingMode: "environment" | "user") => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraState("unavailable");
        return;
      }
      stopCamera();
      setCameraState("loading");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setCameraState("live");
      } catch (error) {
        const n = error instanceof DOMException ? error.name : "";
        if (n === "NotAllowedError" || n === "SecurityError") setCameraState("denied");
        else if (n === "NotFoundError" || n === "OverconstrainedError") setCameraState("unavailable");
        else setCameraState("error");
      }
    },
    [stopCamera],
  );

  useEffect(() => {
    void startCamera("environment");
    return () => {
      stopCamera();
      pagesRef.current.forEach((p) => revoke(p.src));
    };
  }, [startCamera, stopCamera]);

  const switchCamera = () => {
    const next = facing === "environment" ? "user" : "environment";
    setFacing(next);
    void startCamera(next);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
    if (!track || !caps?.torch) {
      toast.info("Flash is not supported on this device.");
      return;
    }
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn((v) => !v);
    } catch {
      toast.error("Flash is not supported on this device.");
    }
  };

  const scanQr = async () => {
    type Detector = new (o?: unknown) => { detect: (s: unknown) => Promise<{ rawValue: string }[]> };
    const BarcodeDetector = (window as unknown as { BarcodeDetector?: Detector }).BarcodeDetector;
    if (!BarcodeDetector) {
      toast.info("QR scanning isn't supported in this browser.");
      return;
    }
    if (cameraState !== "live" || !videoRef.current) {
      toast.info("Start the camera to scan a QR code.");
      return;
    }
    try {
      const found = await new BarcodeDetector({ formats: ["qr_code"] }).detect(videoRef.current);
      const value = found[0]?.rawValue;
      if (!value) {
        toast.info("No QR code in view — hold it steady and try again.");
        return;
      }
      const isUrl = /^https?:\/\//i.test(value);
      toast.success(value, {
        action: isUrl
          ? { label: "Open", onClick: () => window.open(value, "_blank", "noopener") }
          : { label: "Copy", onClick: () => void navigator.clipboard?.writeText(value) },
      });
    } catch {
      toast.error("QR scanning failed on this device.");
    }
  };

  // ---------- Pages ----------
  const addSource = (src: string) => {
    if (retakeIndex !== null) {
      const index = retakeIndex;
      setPages((prev) => {
        const next = [...prev];
        const old = next[index];
        revoke(old?.src);
        next[index] = { id: uid("raw"), src, filter: old?.filter ?? "original" };
        return next;
      });
      setCurrent(index);
      setRetakeIndex(null);
    } else {
      setPages((prev) => {
        setCurrent(prev.length);
        return [...prev, { id: uid("raw"), src, filter: "original" }];
      });
    }
    setView("review");
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast.error("The camera isn't ready yet.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast.error("Could not capture on this browser.");
      return;
    }
    ctx.drawImage(video, 0, 0);
    setBusy("Capturing…");
    canvas.toBlob(
      (blob) => {
        setBusy(null);
        canvas.width = canvas.height = 0;
        if (!blob) {
          toast.error("Capture failed — try again.");
          return;
        }
        addSource(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.95,
    );
  };

  const onImport = (files: FileList | null) => {
    const selected = Array.from(files ?? []);
    if (!selected.length) return;
    const valid = selected.filter((file) =>
      /^image\/(jpeg|jpg|png|webp)$/i.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name),
    );
    if (valid.length !== selected.length) toast.error("Some files were skipped. Choose JPG, JPEG, PNG or WebP images.");
    if (!valid.length) return;
    toast.success(`${valid.length} image${valid.length === 1 ? "" : "s"} selected`);
    setRetakeIndex(null);
    setCurrent(pages.length + valid.length - 1);
    setPages((prev) => [...prev, ...valid.map((file) => ({ id: uid("raw"), src: URL.createObjectURL(file), filter: "original" as FilterId }))]);
    setView("review");
  };

  const replaceSrc = (index: number, src: string) =>
    setPages((prev) => {
      const next = [...prev];
      const old = next[index];
      if (!old) return prev;
      revoke(old.src);
      next[index] = { ...old, src };
      return next;
    });

  const rotatePage = async (dir: 1 | -1) => {
    if (!page) return;
    setBusy("Rotating…");
    try {
      const { processImage } = await import("@/lib/image");
      const out = await processImage(page.src, {
        filter: "original",
        rotation: dir === 1 ? 90 : 270,
        brightness: 0,
        contrast: 1,
        maxSize: 4096,
        quality: 0.95,
      });
      replaceSrc(current, out.dataUrl);
    } catch {
      toast.error("Could not rotate this page.");
    } finally {
      setBusy(null);
    }
  };

  const deletePage = (index: number) => {
    setPages((prev) => {
      revoke(prev[index]?.src);
      const next = prev.filter((_, i) => i !== index);
      setCurrent((c) => Math.max(0, Math.min(c, next.length - 1)));
      if (!next.length) setView("camera");
      return next;
    });
  };

  const movePage = (dir: -1 | 1) => {
    const target = current + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const a = next[current];
      const b = next[target];
      if (!a || !b) return prev;
      next[current] = b;
      next[target] = a;
      return next;
    });
    setCurrent(target);
  };

  const setPageFilter = (filter: FilterId) =>
    setPages((prev) => prev.map((p, i) => (i === current ? { ...p, filter } : p)));

  // Optional filter preview, only computed when the user picks a non-original filter.
  useEffect(() => {
    setFilterPreview(null);
    if (!page || page.filter === "original" || view !== "review") return;
    let cancelled = false;
    void import("@/lib/image")
      .then(({ processImage }) =>
        processImage(page.src, {
          filter: page.filter,
          rotation: 0,
          brightness: 0,
          contrast: 1,
          maxSize: 1200,
          quality: 0.85,
        }),
      )
      .then((out) => {
        if (!cancelled) setFilterPreview(out.dataUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [page, view]);

  // ---------- Crop ----------
  const measureImage = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    setImgBox({ left: img.offsetLeft, top: img.offsetTop, width: img.offsetWidth, height: img.offsetHeight });
  }, []);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measureImage);
    ro.observe(img);
    measureImage();
    const raf = requestAnimationFrame(measureImage);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [measureImage, view, current]);

  const openCrop = async () => {
    if (!page) return;
    setView("crop");
    setQuad(FULL);
    if (!autoDetect) return;
    try {
      const { detectDocumentQuad } = await import("@/lib/crop");
      setQuad(await detectDocumentQuad(page.src));
    } catch {
      setQuad(FULL);
    }
  };

  const detectNow = async () => {
    if (!page) return;
    setBusy("Detecting edges…");
    try {
      const { detectDocumentQuad } = await import("@/lib/crop");
      setQuad(await detectDocumentQuad(page.src));
    } catch {
      toast.error("Could not detect edges — drag the corners instead.");
    } finally {
      setBusy(null);
    }
  };

  const applyCrop = async () => {
    if (!page) return;
    setBusy("Processing crop…");
    try {
      const { warpPerspective } = await import("@/lib/crop");
      const out = await warpPerspective(page.src, quad, 0.95);
      replaceSrc(current, out.dataUrl);
      setView("review");
      toast.success("Page cropped");
    } catch {
      toast.error("Could not crop this page.", { action: { label: "Retry", onClick: () => void applyCrop() } });
    } finally {
      setBusy(null);
    }
  };

  const dragCorner = (index: number) => (event: React.PointerEvent) => {
    event.preventDefault();
    const img = imgRef.current;
    if (!img) return;
    const box = img.getBoundingClientRect();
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

  // ---------- PDF ----------
  const createPdf = async () => {
    if (!pages.length) return;
    setBusy("Creating PDF…");
    try {
      const [{ processImage }, { createDocFromImages }] = await Promise.all([
        import("@/lib/image"),
        import("@/lib/docs"),
      ]);
      const built = [];
      for (const p of pages) {
        const out = await processImage(p.src, {
          filter: p.filter,
          rotation: 0,
          brightness: 0,
          contrast: 1,
          maxSize: 2400,
          quality: jpegQuality,
        });
        built.push({ id: uid("pg"), image: out.dataUrl, width: out.width, height: out.height });
      }
      const doc = await createDocFromImages(name.trim() || modeMeta.name, built, "scan");
      addDoc(doc);
      stopCamera();
      setCreatedDoc(doc);
      setView("complete");
      toast.success("PDF created successfully");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the PDF", {
        action: { label: "Retry", onClick: () => void createPdf() },
      });
    } finally {
      setBusy(null);
    }
  };

  const chooseMode = (m: (typeof MODES)[number]) => {
    setMode(m.id);
    setAutoDetect(m.autoDetect);
    if (!pages.length) setName(m.name);
  };

  const openThumbnail = () => {
    if (pages.length) {
      setCurrent(pages.length - 1);
      setView("review");
    } else if (recentDoc) {
      void navigate({ to: "/app/editor/$docId", params: { docId: recentDoc.id } });
    } else {
      toast.info("No scans yet — capture a page first.");
    }
  };

  const polygon = quad.map((p) => `${(p.x * 100).toFixed(2)}% ${(p.y * 100).toFixed(2)}%`).join(", ");
  const thumb = pages[pages.length - 1]?.src ?? recentDoc?.pages[0]?.image;
  const iconBtn = "mx-auto grid size-11 place-items-center rounded-xl transition-colors disabled:opacity-40";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-camera text-camera-foreground">
      {/* TOP BAR */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-3">
        <Button asChild variant="ghost" size="icon" className="rounded-full text-camera-foreground hover:bg-camera-panel">
          <Link to="/" aria-label="Back to PDFCreature">
            <Home className="size-5" />
          </Link>
        </Button>
        <span className="flex items-center gap-2">
          <BrandMark className="size-6" />
          <span className="font-display text-sm font-semibold tracking-tight">PDFCreature</span>
        </span>
        {view === "camera" ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Scan a QR code"
            className="rounded-full text-camera-foreground hover:bg-camera-panel"
            onClick={() => void scanQr()}
          >
            <QrCode className="size-5" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to camera"
            className="rounded-full text-camera-foreground hover:bg-camera-panel"
            onClick={() => {
              setRetakeIndex(null);
              setView("camera");
            }}
          >
            <Camera className="size-5" />
          </Button>
        )}
      </header>

      {/* MAIN AREA */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {/* Video stays mounted so the stream survives review/crop. */}
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={cn(
            "absolute inset-0 h-full w-full object-cover",
            (view !== "camera" || cameraState !== "live") && "invisible",
            facing === "user" && "-scale-x-100",
          )}
        />

        {view === "complete" && createdDoc && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 overflow-y-auto px-6 py-8 text-center">
            <Check className="size-10 text-primary" />
            <div>
              <h1 className="text-2xl font-semibold">PDF created successfully</h1>
              <p className="mt-2 text-sm text-camera-foreground/70">{createdDoc.name} · {createdDoc.pageCount} page{createdDoc.pageCount === 1 ? "" : "s"}</p>
            </div>
            {createdDoc.pages[0] && <img src={createdDoc.pages[0].image} alt="PDF preview" className="max-h-[35vh] max-w-[min(72vw,24rem)] rounded-lg object-contain" />}
            <div className="flex max-w-sm flex-wrap justify-center gap-2">
              <Button onClick={() => void navigate({ to: "/app/editor/$docId", params: { docId: createdDoc.id } })}>Open PDF</Button>
              <Button variant="secondary" onClick={() => {
                if (!createdDoc.pdfData) return;
                const data = atob(createdDoc.pdfData.split(",")[1] ?? "");
                const bytes = new Uint8Array(data.length);
                for (let i = 0; i < data.length; i += 1) bytes[i] = data.charCodeAt(i);
                const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = `${createdDoc.name || "scan"}.pdf`;
                anchor.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}>Download</Button>
              <Button variant="secondary" onClick={() => {
                if (!navigator.share || !createdDoc.pdfData) { toast.info("Sharing is not available in this browser."); return; }
                const data = atob(createdDoc.pdfData.split(",")[1] ?? "");
                const bytes = new Uint8Array(data.length);
                for (let i = 0; i < data.length; i += 1) bytes[i] = data.charCodeAt(i);
                const file = new File([bytes], `${createdDoc.name || "scan"}.pdf`, { type: "application/pdf" });
                if (navigator.canShare && !navigator.canShare({ files: [file] })) {
                  toast.info("This browser cannot share PDF files. Download the PDF instead.");
                  return;
                }
                void navigator.share({ files: [file], title: createdDoc.name }).catch(() => toast.info("Sharing was cancelled."));
              }}>Share</Button>
              <Button variant="secondary" onClick={() => {
                pages.forEach((p) => revoke(p.src));
                setCreatedDoc(null);
                setPages([]);
                setCurrent(0);
                setName(modeMeta.name);
                setView("camera");
                void startCamera(facing);
              }}>Scan another</Button>
              <span className="basis-full text-xs text-camera-foreground/70">Saved to PDFCreature Files</span>
              <Button variant="ghost" onClick={() => void navigate({ to: "/app/files" })}>View PDFCreature Files</Button>
              <Button variant="ghost" onClick={() => void navigate({ to: "/" })}>Back to PDFCreature</Button>
            </div>
          </div>
        )}

        {view === "camera" && cameraState === "live" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
            <div
              className="max-h-full w-full max-w-md rounded-2xl border-2 border-accent/60"
              style={{ aspectRatio: String(modeMeta.aspect) }}
            />
          </div>
        )}

        {view === "camera" && cameraState !== "live" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8 text-center">
            {cameraState === "loading" ? (
              <>
                <Loader2 className="size-7 animate-spin text-camera-foreground/70" />
                <p className="text-sm text-camera-foreground/70">Starting camera...</p>
              </>
            ) : (
              <>
                <ScanLine className="size-9 text-camera-foreground/50" />
                <p className="max-w-xs text-base font-medium">
                  {cameraState === "denied"
                    ? "Go to system settings to allow access to camera."
                    : cameraState === "unavailable"
                      ? "Camera is not available on this device."
                      : "The camera couldn't start."}
                </p>
                {cameraState === "denied" && (
                  <p className="max-w-xs text-xs text-camera-foreground/60">
                    Allow camera access for this site in your browser or system settings, then tap the
                    button below.
                  </p>
                )}
                {cameraState !== "unavailable" && (
                  <Button
                    size="lg"
                    className="h-12 rounded-full px-8 text-base"
                    onClick={() => {
                      if (cameraState === "denied") toast.info("Allow camera access in your browser’s site settings, then try again.");
                      void startCamera(facing);
                    }}
                  >
                    {cameraState === "denied" ? "Open Settings" : (
                      <>
                        <RefreshCw className="size-4" /> Try again
                      </>
                    )}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="text-camera-foreground/80 hover:bg-camera-panel"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImageIcon className="size-4" /> Import Images
                </Button>
              </>
            )}
          </div>
        )}

        {(view === "review" || view === "crop") && page && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <img
              ref={imgRef}
              src={view === "review" && filterPreview ? filterPreview : page.src}
              alt={`Page ${current + 1}`}
              onLoad={measureImage}
              draggable={false}
              className="block max-h-full max-w-full select-none"
            />
            {view === "crop" && imgBox.width > 0 && (
              <div
                className="absolute"
                style={{ left: imgBox.left, top: imgBox.top, width: imgBox.width, height: imgBox.height }}
              >
                <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <polygon
                    points={quad.map((p) => `${p.x * 100},${p.y * 100}`).join(" ")}
                    className="fill-primary/20 stroke-primary"
                    strokeWidth="0.6"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <div className="pointer-events-none absolute inset-0 bg-camera/50" style={{ clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${polygon}, ${quad[0].x * 100}% ${quad[0].y * 100}%)` }} />
                {quad.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Crop corner ${i + 1}`}
                    onPointerDown={dragCorner(i)}
                    className="absolute size-8 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-primary bg-camera-panel/80"
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {busy && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-camera/60">
            <span className="flex items-center gap-2 rounded-full bg-camera-panel px-4 py-2 text-sm">
              <Loader2 className="size-4 animate-spin" /> {busy}
            </span>
          </div>
        )}
      </div>

      {/* BOTTOM PANEL */}
      <div className="shrink-0 bg-camera-panel pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {view === "camera" && (
          <>
            <div className="flex gap-2 overflow-x-auto px-4 pb-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mode === m.id}
                  onClick={() => chooseMode(m)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    mode === m.id ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/70",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 items-center gap-1 px-3">
              <button
                type="button"
                aria-label="Open image Gallery"
                onClick={() => fileRef.current?.click()}
                className={cn(iconBtn, "bg-camera text-camera-foreground/80")}
              >
                <ImageIcon className="size-5" />
              </button>
              <button
                type="button"
                aria-pressed={autoDetect}
                aria-label={autoDetect ? "Auto edge detection on" : "Auto edge detection off"}
                onClick={() => {
                  setAutoDetect((v) => !v);
                  toast(autoDetect ? "Auto edge detection off" : "Auto edge detection on");
                }}
                className={cn(iconBtn, autoDetect ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/80")}
              >
                <Crop className="size-5" />
              </button>
              <button
                type="button"
                aria-label={retakeIndex !== null ? "Retake page" : "Capture page"}
                disabled={cameraState !== "live" || Boolean(busy)}
                onClick={capture}
                className="mx-auto grid size-[4.5rem] place-items-center rounded-full border-4 border-camera-foreground/80 disabled:opacity-40"
              >
                <span className="size-14 rounded-full bg-primary" />
              </button>
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  aria-label={torchOn ? "Turn flash off" : "Turn flash on"}
                  disabled={cameraState !== "live"}
                  onClick={() => void toggleTorch()}
                  className={cn("grid size-9 place-items-center rounded-lg disabled:opacity-40", torchOn ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/80")}
                >
                  {torchOn ? <Zap className="size-4" /> : <ZapOff className="size-4" />}
                </button>
                <button
                  type="button"
                  aria-label="Switch camera"
                  disabled={cameraState === "loading" || cameraState === "unavailable"}
                  onClick={switchCamera}
                  className="grid size-9 place-items-center rounded-lg bg-camera text-camera-foreground/80 disabled:opacity-40"
                >
                  <SwitchCamera className="size-4" />
                </button>
              </div>
              <button
                type="button"
                aria-label={pages.length ? `Review ${pages.length} captured pages` : "Open most recent document"}
                onClick={openThumbnail}
                className="relative mx-auto grid size-11 place-items-center overflow-hidden rounded-xl border border-camera-foreground/20 bg-camera"
              >
                {thumb ? (
                  <img src={thumb} alt="" className="size-full object-cover" />
                ) : (
                  <FileCheck2 className="size-4 text-camera-foreground/40" />
                )}
                {pages.length > 0 && (
                  <span className="absolute bottom-0 right-0 rounded-tl bg-accent px-1 text-[0.6rem] font-bold text-accent-foreground">
                    {pages.length}
                  </span>
                )}
              </button>
            </div>
          </>
        )}

        {view === "crop" && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-4">
            <Button variant="secondary" size="sm" onClick={() => setView("review")}>
              <X className="size-4" /> Cancel
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setQuad(FULL)}>
              <Undo2 className="size-4" /> Reset crop
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void detectNow()} disabled={Boolean(busy)}>
              <ScanLine className="size-4" /> Auto detect
            </Button>
            <Button size="sm" onClick={() => void applyCrop()} disabled={Boolean(busy)}>
              <Check className="size-4" /> Apply crop
            </Button>
          </div>
        )}

        {view === "review" && page && (
          <div className="space-y-3 px-4">
            <p className="text-xs text-camera-foreground/70">Scan complete · {pages.length} {pages.length === 1 ? "image" : "images"} selected</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {pages.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Preview page ${i + 1}`}
                  onClick={() => setCurrent(i)}
                  className={cn(
                    "relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border-2",
                    i === current ? "border-accent" : "border-transparent",
                  )}
                >
                  <img src={p.src} alt="" className="size-full object-cover" />
                  <span className="absolute bottom-0 right-0 rounded-tl bg-camera/80 px-1 text-[0.6rem]">{i + 1}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-2 overflow-x-auto">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={page.filter === f.id}
                  onClick={() => setPageFilter(f.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
                    page.filter === f.id ? "bg-accent text-accent-foreground" : "bg-camera text-camera-foreground/70",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => void openCrop()}>
                <Crop className="size-4" /> Crop
              </Button>
              <Button size="sm" variant="secondary" aria-label="Rotate left" onClick={() => void rotatePage(-1)}>
                <RotateCcw className="size-4" />
              </Button>
              <Button size="sm" variant="secondary" aria-label="Rotate right" onClick={() => void rotatePage(1)}>
                <RotateCw className="size-4" />
              </Button>
              <Button size="sm" variant="secondary" aria-label="Move page earlier" disabled={current === 0} onClick={() => movePage(-1)}>
                <ChevronLeft className="size-4" />
              </Button>
              <Button size="sm" variant="secondary" aria-label="Move page later" disabled={current === pages.length - 1} onClick={() => movePage(1)}>
                <ChevronRight className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={cameraState !== "live"}
                onClick={() => {
                  setRetakeIndex(current);
                  setView("camera");
                }}
              >
                <Camera className="size-4" /> Retake
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deletePage(current)}>
                <Trash2 className="size-4" /> Delete
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input
                aria-label="Document name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 min-w-0 basis-full sm:basis-auto sm:flex-1"
              />
              <Button
                variant="secondary"
                className="h-10"
                onClick={() => {
                  setRetakeIndex(null);
                  setView("camera");
                }}
              >
                <Plus className="size-4" /> Add page
              </Button>
              <Button className="h-10" disabled={Boolean(busy)} onClick={() => void createPdf()}>
                <Check className="size-4" /> Create PDF
              </Button>
            </div>
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          onImport(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
