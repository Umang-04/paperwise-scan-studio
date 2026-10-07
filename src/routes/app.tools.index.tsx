import { Link, createFileRoute } from "@tanstack/react-router";
import * as Icons from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { BrandLockup } from "@/components/brand";
import { Input } from "@/components/ui/input";
import { TOOLS, TOOL_GROUP_LABELS } from "@/lib/tools";
import type { ToolGroup } from "@/lib/types";

export const Route = createFileRoute("/app/tools/")({
  head: () => ({
    meta: [
      { title: "PDF tools — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Merge, split, rotate, compress, watermark, number pages, convert images and extract text with PDFCreature tools.",
      },
      { property: "og:title", content: "PDF tools — PDFCreature Docs" },
      {
        property: "og:description",
        content: "PDFCreature tools for merging, splitting, rotating, compressing and converting PDFs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ToolsPage,
});

const GROUP_ORDER: ToolGroup[] = ["organise", "convert", "optimise", "edit", "secure"];

function ToolIcon({ name }: { name: string }) {
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon | undefined>)[name];
  const Fallback = Icons.FileText;
  const Render = Icon ?? Fallback;
  return <Render className="size-5" />;
}

function ToolsPage() {
  const [query, setQuery] = useState("");

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = TOOLS.filter(
      (t) => !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
    );
    return GROUP_ORDER.map((group) => ({
      group,
      tools: list.filter((t) => t.group === group),
    })).filter((g) => g.tools.length > 0);
  }, [query]);

  return (
    <div>
      <Link to="/app/scan" aria-label="PDFCreature" className="mb-5 inline-flex">
        <BrandLockup />
      </Link>
      <PageHeader
        eyebrow="Toolkit"
        title="PDFCreature Tools"
        description="Choose a tool to work with your PDF or images."
        actions={
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools"
            className="w-full sm:w-56"
          />
        }
      />

      <div className="space-y-10">
        {grouped.map(({ group, tools }) => (
          <section key={group}>
            <h2 className="mb-3 font-display text-lg font-semibold">{TOOL_GROUP_LABELS[group]}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <Link
                  key={tool.slug}
                  to="/app/tools/$slug"
                  params={{ slug: tool.slug }}
                  className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/60"
                >
                  <span className="mb-4 flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                    <ToolIcon name={tool.icon} />
                  </span>
                  <h3 className="text-base font-semibold group-hover:text-primary">{tool.name}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{tool.description}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {grouped.length === 0 && (
          <p className="text-sm text-muted-foreground">No tools match “{query}”.</p>
        )}
      </div>
    </div>
  );
}
