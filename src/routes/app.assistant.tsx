import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bot, Loader2, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "@tanstack/react-router";
import { useLibraryHydration } from "@/hooks/use-library-hydration";
import { aiStatus, askAi } from "@/lib/ai.functions";
import { uid } from "@/lib/format";
import { extractPdfText } from "@/lib/pdf";
import { useActiveDocs, useLibrary } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";

export const Route = createFileRoute("/app/assistant")({
  head: () => ({
    meta: [
      { title: "AI document assistant — PDFCreature Docs" },
      {
        name: "description",
        content:
          "Summarise documents, extract dates and amounts, pull key points, translate, and ask questions about any document in your library.",
      },
      { property: "og:title", content: "AI document assistant — PDFCreature Docs" },
      {
        property: "og:description",
        content: "Summaries, key points, dates, amounts, translation and Q&A for your documents.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantPage,
});

type Task = "summarize" | "question" | "explain" | "keypoints" | "dates" | "amounts" | "translate";

const TASKS: { id: Task; label: string }[] = [
  { id: "summarize", label: "Summarise document" },
  { id: "keypoints", label: "Extract key points" },
  { id: "dates", label: "Extract dates" },
  { id: "amounts", label: "Extract amounts" },
  { id: "explain", label: "Explain in plain English" },
  { id: "translate", label: "Translate" },
  { id: "question", label: "Ask a question" },
];

function AssistantPage() {
  useLibraryHydration();
  const { user } = useAuth();
  const [consent,setConsent] = useState(false);
  const [requestError,setRequestError] = useState("");
  const docs = useActiveDocs();
  const chats = useLibrary((s) => s.chats);
  const appendChat = useLibrary((s) => s.appendChat);
  const clearChat = useLibrary((s) => s.clearChat);
  const updateDoc = useLibrary((s) => s.updateDoc);

  const status = useQuery({ queryKey: ["ai-status"], queryFn: () => aiStatus() });
  const ask = useServerFn(askAi);

  const [docId, setDocId] = useState("");
  const [task, setTask] = useState<Task>("summarize");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);

  const doc = docs.find((d) => d.id === docId);
  const messages: ChatMessage[] = (docId && chats[docId]) || [];
  const configured = status.data?.configured ?? false;

  const getText = async (): Promise<string> => {
    if (!doc) throw new Error("Pick a document first.");
    if (doc.ocrText?.trim()) return doc.ocrText;
    if (doc.pdfData) {
      const extracted = await extractPdfText(doc.pdfData);
      if (extracted.replace(/--- Page \d+ ---/g, "").trim()) {
        updateDoc(doc.id, { ocrText: extracted });
        return extracted;
      }
    }
    throw new Error(
      "This document has no readable text. Run it through the OCR workspace first, then come back.",
    );
  };

  const send = async () => {
    if (!doc) {
      toast.error("Pick a document first.");
      return;
    }
    if ((task === "question" || task === "translate") && !prompt.trim()) {
      toast.error(task === "question" ? "Type your question." : "Name the target language.");
      return;
    }
    if(!user || !consent) { toast.error("Sign in and accept external AI processing first."); return; }
    setRequestError("");
    setBusy(true);
    const label = TASKS.find((t) => t.id === task)?.label ?? task;
    appendChat(doc.id, {
      id: uid("msg"),
      role: "user",
      content: prompt.trim() ? `${label}: ${prompt.trim()}` : label,
      createdAt: Date.now(),
    });
    try {
      const text = await getText();
      const payload =
        prompt.trim().length > 0
          ? { task, text, prompt: prompt.trim() }
          : { task, text };
      const res = await ask({ data: { ...payload, history: messages.slice(-8).map(m=>({role:m.role,content:m.content.slice(0,4000)})) } });
      appendChat(doc.id, {
        id: uid("msg"),
        role: "assistant",
        content: res.content,
        createdAt: Date.now(),
      });
      setPrompt("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The assistant request failed.";
      setRequestError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Assistant"
        title="AI document assistant"
        description="Ask about a document, summarise it, or pull out the dates and amounts. Text is sent to the AI service only when you run a request."
      />

      {status.isLoading ? (
        <p className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Checking AI availability…
        </p>
      ) : !configured ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4">
          <AlertTriangle className="mt-0.5 size-5 text-warning" />
          <div className="text-sm">
            <p className="font-medium">AI is not configured for this project.</p>
            <p className="mt-1 text-muted-foreground">
              The assistant needs an AI service key on the server. Until it is added, requests are
              disabled — no fake answers are produced.
            </p>
          </div>
        </div>
      ) : null}

      {!user && <Button asChild className="mb-4"><Link to="/auth">Sign in to use document chat</Link></Button>}
      <label className="mb-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /><span>I agree to send selected document passages and recent conversation to an external AI provider. AI usage draws from workspace credits.</span></label>
      {requestError && <p role="alert" className="mb-4 text-destructive">{requestError}</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div className="space-y-1.5">
            <Label>Document</Label>
            <Select value={docId} onValueChange={setDocId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a document" />
              </SelectTrigger>
              <SelectContent>
                {docs.length === 0 ? (
                  <SelectItem value="none" disabled>
                    No documents yet
                  </SelectItem>
                ) : (
                  docs.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Task</Label>
            <Select value={task} onValueChange={(v) => setTask(v as Task)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASKS.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prompt">
              {task === "question"
                ? "Your question"
                : task === "translate"
                  ? "Target language"
                  : "Extra instructions (optional)"}
            </Label>
            <Input
              id="prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                task === "question"
                  ? "When does this contract expire?"
                  : task === "translate"
                    ? "Spanish"
                    : ""
              }
            />
          </div>

          <Button
            className="w-full"
            disabled={busy || !configured || !docId || !user || !consent}
            onClick={() => void send()}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Run request
          </Button>

          {docId && messages.length > 0 && (
            <Button variant="ghost" className="w-full text-destructive" onClick={() => clearChat(docId)}>
              <Trash2 className="size-4" /> Clear conversation
            </Button>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-base font-semibold">Conversation</h2>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-14 text-center">
              <Bot className="size-8 text-primary" />
              <p className="max-w-sm text-sm text-muted-foreground">
                Pick a document and a task to start. Answers are grounded in the document's own text.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {messages.map((m) => (
                <li
                  key={m.id}
                  className={
                    m.role === "user"
                      ? "ml-auto max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-sm text-primary-foreground"
                      : "max-w-[90%] whitespace-pre-wrap rounded-2xl bg-surface-2 px-4 py-2.5 text-sm"
                  }
                >
                  {m.content}
                </li>
              ))}
            </ul>
          )}
          {busy && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Thinking…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
