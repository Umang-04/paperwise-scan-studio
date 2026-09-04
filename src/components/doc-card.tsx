import { Link } from "@tanstack/react-router";
import { Download, FileText, MoreVertical, Pencil, Star, Trash2, Undo2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { dataUrlToBlob, downloadBlob, formatBytes, formatRelative, slugifyName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Doc } from "@/lib/types";

export function DocCard({
  doc,
  onToggleFavorite,
  onTrash,
  onRestore,
  onDelete,
}: {
  doc: Doc;
  onToggleFavorite: (id: string) => void;
  onTrash: (id: string) => void;
  onRestore?: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  const cover = doc.pages[0]?.image;

  const download = () => {
    if (!doc.pdfData) return;
    downloadBlob(dataUrlToBlob(doc.pdfData), `${slugifyName(doc.name)}.pdf`);
  };

  return (
    <div className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/50">
      <Link
        to="/app/editor/$docId"
        params={{ docId: doc.id }}
        className="block aspect-[3/4] overflow-hidden bg-surface-2"
      >
        {cover ? (
          <img
            src={cover}
            alt={`First page of ${doc.name}`}
            loading="lazy"
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <FileText className="size-8" />
          </div>
        )}
      </Link>

      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <Link
            to="/app/editor/$docId"
            params={{ docId: doc.id }}
            className="line-clamp-2 text-sm font-medium leading-snug hover:text-primary"
          >
            {doc.name}
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Document actions">
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to="/app/editor/$docId" params={{ docId: doc.id }}>
                  <Pencil className="size-4" /> Open editor
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={download} disabled={!doc.pdfData}>
                <Download className="size-4" /> Download PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onToggleFavorite(doc.id)}>
                <Star className="size-4" /> {doc.favorite ? "Remove star" : "Star"}
              </DropdownMenuItem>
              {doc.trashed ? (
                <>
                  <DropdownMenuItem onClick={() => onRestore?.(doc.id)}>
                    <Undo2 className="size-4" /> Restore
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete?.(doc.id)}>
                    <Trash2 className="size-4" /> Delete forever
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem className="text-destructive" onClick={() => onTrash(doc.id)}>
                  <Trash2 className="size-4" /> Move to trash
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{doc.pageCount} {doc.pageCount === 1 ? "page" : "pages"}</span>
          <span aria-hidden>·</span>
          <span>{formatBytes(doc.size)}</span>
          <span aria-hidden>·</span>
          <span>{formatRelative(doc.updatedAt)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {doc.favorite && (
            <Badge variant="secondary" className="gap-1">
              <Star className={cn("size-3 fill-current text-warning")} /> Starred
            </Badge>
          )}
          {doc.ocrText && <Badge variant="outline">OCR</Badge>}
          {doc.signed && <Badge variant="outline">Signed</Badge>}
          {doc.tags.slice(0, 2).map((tag) => (
            <Badge key={tag} variant="outline" className="capitalize">
              {tag}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}
