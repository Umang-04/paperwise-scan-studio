import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Bot,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  Loader2,
  ScanLine,
  ScanText,
  Search,
  Star,
  Upload,
  Wrench,
} from "lucide-react";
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
import { formatBytes } from "@/lib/format";
import { selectStorageUsed, useLibrary } from "@/lib/store";
import { useAuth } from "@/hooks/use-auth";
import type { Doc } from "@/lib/types";

export const Route = createFileRoute("/app/")({
  head: () => ({
    meta: [
      { title: "Dashboard — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Your PDFCreature Docs dashboard: recent documents, quick scan and upload, search, and PDF tool shortcuts.",
      },
      { property: "og:title", content: "Dashboard — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Recent documents, scanning and PDF tools in one private workspace.",
      },
    ],
  }),
  component: Dashboard,
});

type SortKey = "date" | "name" | "size";

const SHORTCUTS = [
  { to: "/app/scan" as const, label: "Scan", icon: ScanLine },
  { to: "/app/tools" as const, label: "PDF tools", icon: Wrench },
  { to: "/app/ocr" as const, label: "OCR", icon: ScanText },
  { to: "/app/assistant" as const, label: "Assistant", icon: Bot },
];

function Dashboard() {
  const hydrated = useLibraryHydration();
  const { user } = useAuth();
  const docs = useLibrary((s) => s.docs);
  const addDoc = useLibrary((s) => s.addDoc);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const trashDoc = useLibrary((s) => s.trashDoc);
  const gridView = useLibrary((s) => s.settings.gridView);
  const setSettings = useLibrary((s) => s.setSettings);
  const storage = useLibrary(selectStorageUsed);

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

  const active = docs.filter((d) => !d.trashed);

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title={user?.email ? `Welcome back, ${user.email.split("@")[0]}` : "Welcome to PDFCreature Docs"}
        description="Scan, organise and process documents right here. Nothing leaves this device."
        actions={
          <>
            <Button asChild>
              <Link to="/app/scan">
                <ScanLine className="size-4" /> Scan document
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Documents" value={String(active.length)} icon={FileText} />
        <Stat label="Starred" value={String(active.filter((d) => d.favorite).length)} icon={Star} />
        <Stat label="Pages" value={String(active.reduce((n, d) => n + d.pageCount, 0))} icon={FolderOpen} />
        <Stat label="On-device storage" value={formatBytes(storage)} icon={LayoutGrid} />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SHORTCUTS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/60"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
              <Icon className="size-5" />
            </span>
            <span className="text-sm font-medium">{label}</span>
          </Link>
        ))}
      </div>

      <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-lg font-semibold">Recent documents</h2>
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
          <Button
            variant="outline"
            size="icon"
            aria-label={gridView ? "Switch to list view" : "Switch to grid view"}
            onClick={() => setSettings({ gridView: !gridView })}
          >
            {gridView ? <List className="size-4" /> : <LayoutGrid className="size-4" />}
          </Button>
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
                  <ScanLine className="size-4" /> Scan document
                </Link>
              </Button>
            }
          />
        ) : (
          <div
            className={
              gridView
                ? "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                : "grid grid-cols-1 gap-3 sm:grid-cols-2"
            }
          >
            {visible.slice(0, 20).map((doc) => (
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

export function sortDocs(list: Doc[], sort: SortKey): Doc[] {
  const copy = [...list];
  if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "size") return copy.sort((a, b) => b.size - a.size);
  return copy.sort((a, b) => b.updatedAt - a.updatedAt);
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof FileText;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 font-display text-2xl font-semibold">{value}</p>
    </div>
  );
}
