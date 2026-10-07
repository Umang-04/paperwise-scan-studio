import { createFileRoute } from "@tanstack/react-router";
import { LogIn, LogOut, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { formatBytes } from "@/lib/format";
import { FILTER_IDS, FILTER_LABELS } from "@/lib/image";
import { OCR_LANGUAGES } from "@/lib/ocr";
import { selectStorageUsed, useLibrary } from "@/lib/store";
import type { FilterId } from "@/lib/types";

export const Route = createFileRoute("/app/settings")({
  head: () => ({
    meta: [
      { title: "Settings — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Choose your theme, default scan filter, OCR language, export quality and manage on-device storage for PDFCreature Docs.",
      },
      { property: "og:title", content: "Settings — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Theme, scan filters, OCR language, export quality and storage controls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  useLibraryHydration();
  const settings = useLibrary((s) => s.settings);
  const setSettings = useLibrary((s) => s.setSettings);
  const docs = useLibrary((s) => s.docs);
  const storage = useLibrary(selectStorageUsed);
  const emptyTrash = useLibrary((s) => s.emptyTrash);
  const { user, signOut } = useAuth();

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Preferences"
        description="These settings are saved in this browser alongside your documents."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-5 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-base font-semibold">Appearance & scanning</h2>

          <Row label="Light theme" hint="Switch between the obsidian dark and paper light theme.">
            <Switch
              checked={settings.theme === "light"}
              onCheckedChange={(v) => setSettings({ theme: v ? "light" : "dark" })}
            />
          </Row>

          <Row label="Grid view by default" hint="Otherwise documents open in a list.">
            <Switch
              checked={settings.gridView}
              onCheckedChange={(v) => setSettings({ gridView: v })}
            />
          </Row>

          <Row label="Auto-OCR new scans" hint="Runs recognition right after saving a scan.">
            <Switch checked={settings.autoOcr} onCheckedChange={(v) => setSettings({ autoOcr: v })} />
          </Row>

          <div className="space-y-1.5">
            <Label>Default scan filter</Label>
            <Select
              value={settings.defaultFilter}
              onValueChange={(v) => setSettings({ defaultFilter: v as FilterId })}
            >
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

          <div className="space-y-1.5">
            <Label>OCR language</Label>
            <Select value={settings.ocrLang} onValueChange={(v) => setSettings({ ocrLang: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OCR_LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Export quality ({Math.round(settings.jpegQuality * 100)}%)</Label>
            <Slider
              value={[settings.jpegQuality]}
              min={0.4}
              max={0.95}
              step={0.01}
              onValueChange={([v]) => setSettings({ jpegQuality: v ?? 0.82 })}
            />
          </div>
        </section>

        <section className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-display text-base font-semibold">Storage</h2>
            <p className="text-sm text-muted-foreground">
              {docs.filter((d) => !d.trashed).length} documents ·{" "}
              {docs.filter((d) => d.trashed).length} in trash · {formatBytes(storage)} used in this
              browser.
            </p>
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
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-display text-base font-semibold">Account</h2>
            {user ? (
              <>
                <p className="text-sm">{user.email}</p>
                <Button variant="secondary" onClick={() => void signOut()}>
                  <LogOut className="size-4" /> Sign out
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  You're working locally. Signing in keeps preferences with your profile; documents
                  always stay on this device.
                </p>
                <Button asChild variant="secondary">
                  <Link to="/auth">
                    <LogIn className="size-4" /> Sign in
                  </Link>
                </Button>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-surface-2 p-5 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Needs server configuration</p>
            <p className="mt-1">
              Password-protecting PDFs, unlocking encrypted PDFs and Office-format conversion all
              require a server-side engine that isn't set up in this project. The AI assistant needs
              an AI service key.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}
