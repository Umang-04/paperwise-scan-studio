import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bot,
  FileSignature,
  FolderOpen,
  LogIn,
  LogOut,
  Menu,
  ScanLine,
  ScanText,
  Settings,
  Wrench,
  UserRound,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

type NavItem = {
  to: "/app/scan" | "/app/files" | "/app/tools" | "/app/ocr" | "/app/assistant" | "/app/sign" | "/app/settings";
  label: string;
  icon: typeof ScanLine;
};

const NAV: NavItem[] = [
  { to: "/app/scan", label: "Scan", icon: ScanLine },
  { to: "/app/files", label: "Files", icon: FolderOpen },
  { to: "/app/tools", label: "PDF tools", icon: Wrench },
  { to: "/app/ocr", label: "OCR", icon: ScanText },
  { to: "/app/assistant", label: "Assistant", icon: Bot },
  { to: "/app/sign", label: "Fill & sign", icon: FileSignature },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV: { to: "/app" | NavItem["to"]; label: string; icon: typeof ScanLine }[] = [
  { to: "/app", label: "Home", icon: HomeIcon },
  { to: "/app/files", label: "Files", icon: FolderOpen },
  { to: "/app/scan", label: "Scan", icon: ScanLine },
  { to: "/app/tools", label: "Tools", icon: Wrench },
  { to: "/app/settings", label: "Profile", icon: UserRound },
];

function HomeIcon(props: React.ComponentProps<typeof FolderOpen>) {
  return <BrandMark className={props.className} />;
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to === "/app" }}
          onClick={onNavigate}
          className="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-accent-foreground"
        >
          <Icon className="size-4 shrink-0 transition-colors group-data-[status=active]:text-primary" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function AccountBlock() {
  const { user, signOut } = useAuth();

  if (!user) {
    return (
      <div className="rounded-xl border border-border bg-surface-2 p-3">
        <p className="text-xs text-muted-foreground">
          Working locally. Sign in to keep a profile across devices — documents always stay on this
          device.
        </p>
        <Button asChild size="sm" variant="secondary" className="mt-3 w-full">
          <Link to="/auth">
            <LogIn className="size-4" /> Sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3">
      <p className="truncate text-sm font-medium">{user.email}</p>
      <p className="text-xs text-muted-foreground">Signed in</p>
      <Button size="sm" variant="ghost" className="mt-2 w-full justify-start" onClick={() => void signOut()}>
        <LogOut className="size-4" /> Sign out
      </Button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-sidebar-border bg-sidebar p-4 lg:flex">
        <div className="space-y-6">
          <Link to="/app/scan" className="block px-2 py-1">
            <BrandLockup />
          </Link>
          <NavLinks />
        </div>
        <AccountBlock />
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border glass-panel px-4 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open navigation">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-4">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="space-y-6">
                <BrandLockup />
                <NavLinks onNavigate={() => setOpen(false)} />
                <AccountBlock />
              </div>
            </SheetContent>
          </Sheet>
          <BrandLockup compact={false} />
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border glass-panel lg:hidden">
        {MOBILE_NAV.map(({ to, label, icon: Icon }) => {
          const active = to === "/app" ? pathname === "/app" : pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[0.68rem] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
