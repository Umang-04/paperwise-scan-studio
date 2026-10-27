import { Outlet, createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/app")({
  head: () => ({ meta: [
    { title: "Workspace — PDFCreature Docs" },
    { name: "description", content: "Scan, edit and manage local documents and optional private cloud files." },
    { property: "og:title", content: "Workspace — PDFCreature Docs" },
    { property: "og:description", content: "Your PDFCreature document workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AppLayout,
});

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
