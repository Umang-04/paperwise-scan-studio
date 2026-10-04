import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { FileText, Loader2, ScanLine, Search, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DocCard } from "@/components/doc-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { createDocFromPdf } from "@/lib/docs";
import { useLibrary } from "@/lib/store";
import { useAuth } from "@/hooks/use-auth";
import type { Doc } from "@/lib/types";

export const Route = createFileRoute("/app/")({
  beforeLoad: () => {
    throw redirect({ to: "/app/scan" });
  },
  head: () => ({
    meta: [
      { title: "PDFCreature Files — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Browse recent PDFCreature documents or scan a new document into a PDF.",
      },
      { property: "og:title", content: "PDFCreature Files — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Recent documents and direct access to PDFCreature scanning.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type SortKey = "date" | "name" | "size";

function Dashboard() {
  const hydrated = useLibraryHydration();
  const { user } = useAuth();
  const docs = useLibrary((s) => s.docs);
  const addDoc = useLibrary((s) => s.addDoc);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const trashDoc = useLibrary((s) => s.trashDoc);

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("date");
  const [importing, setImporting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs.filter(
      (d) => !d.trashed && (!q || d.name.toLowerCase().includes(q) || d.tags.some((t) => t.includes(q))),
    );
    return sortDocs(list, sort);
  }, [docs, query, sort]);

  const onFiles = async (files: File[]) => {
    setImporting(true);
    try {
      for (const file of files) {
        const doc = await createDocFromPdf(file.name.replace(/\.pdf$/i, ""), file, "import");
        addDoc(doc);
      }
      toast.success(`${files.length} document${files.length === 1 ? "" : "s"} imported`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="PDFCreature"
        title="Your files"
        description={user?.email ? `Signed in as ${user.email}` : "Create and manage your PDFs."}
        actions={
          <>
            <Button asChild>
              <Link to="/app/scan">
                <ScanLine className="size-4" /> Scan Document
              </Link>
            </Button>
            <Button
              variant="secondary"
              disabled={importing}
              onClick={() => inputRef.current?.click()}
            >
              {importing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              Upload PDF
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) void onFiles(files);
              }}
            />
          </>
        }
      />

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-lg font-semibold">Recent files</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              className="w-full pl-9 sm:w-56"
            />
          </div>
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Newest first</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="size">Largest first</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-4">
        {!hydrated ? (
          <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading your library…
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={query ? "No matches" : "No documents yet"}
            description={
              query
                ? "Try a different search term."
                : "Scan something with your camera or upload a PDF to get started."
            }
            action={
              <Button asChild>
                <Link to="/app/scan">
                  <ScanLine className="size-4" /> Scan Document
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((doc) => (
              <DocCard
                key={doc.id}
                doc={doc}
                onToggleFavorite={toggleFavorite}
                onTrash={(id) => {
                  trashDoc(id, true);
                  toast.success("Moved to trash");
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function sortDocs(list: Doc[], sort: SortKey): Doc[] {
  const copy = [...list];
  if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "size") return copy.sort((a, b) => b.size - a.size);
  return copy.sort((a, b) => b.updatedAt - a.updatedAt);
}
