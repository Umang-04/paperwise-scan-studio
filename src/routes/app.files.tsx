import { createFileRoute } from "@tanstack/react-router";
import { FileText, FolderPlus, Loader2, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CloudFiles, SaveToCloud } from "@/components/cloud-files";
import { DocCard } from "@/components/doc-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { useLibrary } from "@/lib/store";
import type { Doc } from "@/lib/types";

export const Route = createFileRoute("/app/files")({
  head: () => ({
    meta: [
      { title: "Document library — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Browse, search, star, organise into folders and restore documents. Local files and explicitly saved private cloud copies.",
      },
      { property: "og:title", content: "Document library — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Organize local files and access private cloud documents across devices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FilesPage,
});

type ViewId = "all" | "recent" | "favorites" | "trash";
type SortKey = "date" | "name" | "size";

function FilesPage() {
  const hydrated = useLibraryHydration();
  const docs = useLibrary((s) => s.docs);
  const folders = useLibrary((s) => s.folders);
  const addFolder = useLibrary((s) => s.addFolder);
  const removeFolder = useLibrary((s) => s.removeFolder);
  const updateDoc = useLibrary((s) => s.updateDoc);
  const removeDoc = useLibrary((s) => s.removeDoc);
  const trashDoc = useLibrary((s) => s.trashDoc);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const emptyTrash = useLibrary((s) => s.emptyTrash);
  const addDoc = useLibrary((s) => s.addDoc);

  const [view, setView] = useState<ViewId>("all");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("date");
  const [newFolder, setNewFolder] = useState("");
  const [folderOpen, setFolderOpen] = useState(false);
  const [renaming, setRenaming] = useState<Doc | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = docs.filter((d) => (view === "trash" ? d.trashed : !d.trashed));
    if (view === "favorites") list = list.filter((d) => d.favorite);
    if (view === "recent") list = list.filter((d) => Date.now() - d.updatedAt < 1000 * 60 * 60 * 24 * 14);
    if (folderId) list = list.filter((d) => d.folderId === folderId);
    if (q) list = list.filter((d) => d.name.toLowerCase().includes(q));
    const copy = [...list];
    if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "size") return copy.sort((a, b) => b.size - a.size);
    return copy.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [docs, view, folderId, query, sort]);

  const duplicate = (doc: Doc) => {
    addDoc({
      ...doc,
      id: `${doc.id}_copy_${Date.now().toString(36)}`,
      name: `${doc.name} (copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      favorite: false,
    });
    toast.success("Duplicated");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Library"
        title="Your documents"
        description="Search, star, sort and organise. Stored in this browser using IndexedDB."
        actions={
          <>
            <Button variant="secondary" onClick={() => setFolderOpen(true)}>
              <FolderPlus className="size-4" /> New folder
            </Button>
            {view === "trash" && (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => {
                  emptyTrash();
                  toast.success("Trash emptied");
                }}
              >
                <Trash2 className="size-4" /> Empty trash
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={view} onValueChange={(v) => setView(v as ViewId)}>
          <TabsList>
            <TabsTrigger value="all">All files</TabsTrigger>
            <TabsTrigger value="recent">Recent</TabsTrigger>
            <TabsTrigger value="favorites">Favourites</TabsTrigger>
            <TabsTrigger value="trash">Trash</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full pl-9 sm:w-52"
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

      {folders.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge
            variant={folderId === null ? "default" : "outline"}
            className="cursor-pointer"
            onClick={() => setFolderId(null)}
          >
            All folders
          </Badge>
          {folders.map((folder) => (
            <Badge
              key={folder.id}
              variant={folderId === folder.id ? "default" : "outline"}
              className="cursor-pointer gap-1"
              onClick={() => setFolderId(folder.id)}
            >
              {folder.name}
              <button
                type="button"
                aria-label={`Delete folder ${folder.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeFolder(folder.id);
                  if (folderId === folder.id) setFolderId(null);
                }}
                className="ml-1 opacity-70 hover:opacity-100"
              >
                ×
              </button>
            </Badge>
          ))}
        </div>
      )}

      <CloudFiles />
      <h2 className="mt-8 font-display text-xl">On this device</h2>
      <div className="mt-6">
        {!hydrated ? (
          <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading your library…
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={view === "trash" ? "Trash is empty" : "Nothing here yet"}
            description={
              view === "trash"
                ? "Deleted documents appear here until you empty the trash."
                : "Scan or upload a document and it will show up in this list."
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((doc) => (
              <div key={doc.id} className="space-y-2">
                <DocCard
                  doc={doc}
                  onToggleFavorite={toggleFavorite}
                  onTrash={(id) => {
                    trashDoc(id, true);
                    toast.success("Moved to trash");
                  }}
                  onRestore={(id) => {
                    trashDoc(id, false);
                    toast.success("Restored");
                  }}
                  onDelete={(id) => {
                    removeDoc(id);
                    toast.success("Deleted permanently");
                  }}
                />
                {!doc.trashed && (
                  <div className="flex flex-wrap gap-1.5">
                    <SaveToCloud doc={doc} />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setRenaming(doc);
                        setRenameValue(doc.name);
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => duplicate(doc)}
                    >
                      Duplicate
                    </Button>
                    {folders.length > 0 && (
                      <Select
                        value={doc.folderId ?? "none"}
                        onValueChange={(v) => updateDoc(doc.id, { folderId: v === "none" ? null : v })}
                      >
                        <SelectTrigger className="h-7 w-24 text-xs">
                          <SelectValue placeholder="Move" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No folder</SelectItem>
                          {folders.map((f) => (
                            <SelectItem key={f.id} value={f.id}>
                              {f.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>Group related documents together.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="folder-name">Folder name</Label>
            <Input
              id="folder-name"
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              placeholder="Contracts"
            />
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                if (!newFolder.trim()) return;
                addFolder(newFolder.trim());
                setNewFolder("");
                setFolderOpen(false);
                toast.success("Folder created");
              }}
            >
              Create folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename document</DialogTitle>
            <DialogDescription>Only the name changes — the file stays intact.</DialogDescription>
          </DialogHeader>
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
          <DialogFooter>
            <Button
              onClick={() => {
                if (renaming && renameValue.trim()) {
                  updateDoc(renaming.id, { name: renameValue.trim() });
                  toast.success("Renamed");
                }
                setRenaming(null);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
