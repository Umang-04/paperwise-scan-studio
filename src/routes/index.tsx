import { Link, createFileRoute } from "@tanstack/react-router";
import { ScanLine, Wrench } from "lucide-react";

import { BrandLockup } from "@/components/brand";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PDFCreature Docs — Scan and create PDFs" },
      { name: "description", content: "Scan documents, create PDFs and manage your PDFCreature files." },
      { property: "og:title", content: "PDFCreature Docs — Scan and create PDFs" },
      { property: "og:description", content: "Open the PDFCreature document scanner or PDF tools." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function Home() {
  const { user, loading } = useAuth();
  return (
    <main className="flex min-h-screen flex-col bg-background">
      <header className="flex h-16 items-center justify-between border-b border-border px-5 sm:px-8">
        <BrandLockup />
        <Button asChild variant="ghost" size="sm">
          {user ? <Link to="/app/settings">Your account</Link> : <Link to="/auth">{loading ? "Checking account…" : "Sign in"}</Link>}
        </Button>
      </header>
      <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
        <h1 className="font-display text-4xl font-semibold">PDFCreature</h1>
        <p className="mt-2 text-muted-foreground">Scan documents and create PDFs.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/app/scan"><ScanLine className="size-4" /> Scan Document</Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link to="/app/tools"><Wrench className="size-4" /> PDF Tools</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}