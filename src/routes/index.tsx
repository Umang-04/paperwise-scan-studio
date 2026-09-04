import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Bot,
  FileSignature,
  Lock,
  ScanLine,
  ScanText,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";

import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PDFCreature Docs — Scan, edit and sign PDFs in your browser" },
      {
        name: "description",
        content:
          "PDFCreature Docs is a private document workspace: scan with your camera, run OCR, merge and split PDFs, fill and sign — all processed on your device.",
      },
      { property: "og:title", content: "PDFCreature Docs — private PDF workspace" },
      {
        property: "og:description",
        content:
          "Scan, OCR, organise, edit and sign PDFs entirely in the browser. Nothing is uploaded.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: ScanLine, title: "Camera scanner", body: "Capture multi-page scans and clean them up with document filters." },
  { icon: Wrench, title: "12 PDF tools", body: "Merge, split, rotate, compress, watermark, number pages and more." },
  { icon: ScanText, title: "On-device OCR", body: "Pull editable text out of scans in 11 languages using WASM OCR." },
  { icon: Bot, title: "AI assistant", body: "Summarise, extract dates and amounts, translate and ask questions." },
  { icon: FileSignature, title: "Fill & sign", body: "Draw a signature, add text and dates, then stamp it into the PDF." },
  { icon: Lock, title: "Private by design", body: "Documents stay in your browser's storage — never uploaded to a server." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <BrandLockup />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/app">Open workspace</Link>
          </Button>
        </div>
      </header>

      <main>
        <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" /> Everything runs on your device
          </span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            A document workspace that never uploads your files.
          </h1>
          <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            PDFCreature Docs turns your browser into a full scanner, PDF toolkit, OCR engine and
            signing desk. Scan a contract, clean it up, extract the text and sign it — offline.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/app/scan">
                <ScanLine className="size-4" /> Start scanning
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/app/tools">Browse PDF tools</Link>
            </Button>
          </div>

          <dl className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["12", "PDF tools"],
              ["11", "OCR languages"],
              ["0", "Files uploaded"],
              ["100%", "In-browser"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-border bg-surface p-4">
                <dt className="font-display text-2xl font-semibold">{value}</dt>
                <dd className="text-xs text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border-y border-border bg-surface/50 py-16">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">
              Built for real document work
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <Card key={title} className="border-border bg-card">
                  <CardContent className="pt-6">
                    <span className="mb-4 flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Icon className="size-5" />
                    </span>
                    <h3 className="text-base font-semibold">{title}</h3>
                    <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col items-start gap-6 rounded-3xl border border-border bg-surface p-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold">Open the workspace</h2>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                No account required to work locally. Sign in only if you want a profile that follows
                you between devices.
              </p>
            </div>
            <Button asChild size="lg">
              <Link to="/app">
                <ShieldCheck className="size-4" /> Launch PDFCreature Docs
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <BrandLockup compact />
          <p>© {new Date().getFullYear()} PDFCreature Docs. Processed locally, always.</p>
        </div>
      </footer>
    </div>
  );
}
