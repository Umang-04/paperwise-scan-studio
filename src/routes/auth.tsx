import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Sign in or create a PDFCreature Docs account to keep your profile and settings across devices. Documents always stay on your device.",
      },
      { property: "og:title", content: "Sign in — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Access your PDFCreature Docs profile. Documents never leave your browser.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const run = async (mode: "in" | "up") => {
    if (!email || password.length < 6) {
      toast.error("Enter an email and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "in") {
        await signIn(email, password);
        toast.success("Welcome back.");
        void navigate({ to: "/app" });
      } else {
        await signUp(email, password, name);
        toast.success("Account created. Check your inbox to confirm your email.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" className="mb-8">
        <BrandLockup />
      </Link>

      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader>
          <h1 className="font-display text-xl font-semibold">Your PDFCreature profile</h1>


          <CardDescription>
            Signing in syncs preferences only. Documents stay in this browser.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="in">
            <TabsList className="w-full">
              <TabsTrigger value="in" className="flex-1">
                Sign in
              </TabsTrigger>
              <TabsTrigger value="up" className="flex-1">
                Create account
              </TabsTrigger>
            </TabsList>

            <TabsContent value="in" className="mt-5 space-y-4">
              <Field id="in-email" label="Email" type="email" value={email} onChange={setEmail} />
              <Field
                id="in-password"
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
              />
              <Button className="w-full" disabled={busy} onClick={() => void run("in")}>
                {busy && <Loader2 className="size-4 animate-spin" />} Sign in
              </Button>
            </TabsContent>

            <TabsContent value="up" className="mt-5 space-y-4">
              <Field id="up-name" label="Full name" type="text" value={name} onChange={setName} />
              <Field id="up-email" label="Email" type="email" value={email} onChange={setEmail} />
              <Field
                id="up-password"
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
              />
              <Button className="w-full" disabled={busy} onClick={() => void run("up")}>
                {busy && <Loader2 className="size-4 animate-spin" />} Create account
              </Button>
            </TabsContent>
          </Tabs>

          <Button asChild variant="ghost" className="mt-4 w-full">
            <Link to="/app">Continue without an account</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  id,
  label,
  type,
  value,
  onChange,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
