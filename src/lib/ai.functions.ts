import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { relevantPassages } from "./cloud-rules";

export const aiStatus = createServerFn({ method: "GET" }).handler(async () => ({
  configured: Boolean(process.env["LOVABLE_API_KEY"]),
}));

const askSchema = z.object({
  task: z.enum([
    "summarize",
    "question",
    "explain",
    "keypoints",
    "dates",
    "amounts",
    "translate",
  ]),
  text: z.string().min(1).max(60_000),
  prompt: z.string().max(2000).optional(),
  history: z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().max(4000)})).max(8).optional(),
});

const INSTRUCTIONS: Record<z.infer<typeof askSchema>["task"], string> = {
  summarize: "Summarise the document in a short paragraph followed by 3-5 bullets.",
  question: "Answer the user's question using only the document. Say if it is not covered.",
  explain: "Explain the document (or the highlighted part) in plain, simple language.",
  keypoints: "List the most important points as concise bullets.",
  dates: "Extract every date, deadline and duration as a bullet list with context.",
  amounts: "Extract every monetary amount, tax and total as a bullet list with context.",
  translate: "Translate the document into the language the user requests.",
};

export const askAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => askSchema.parse(data))
  .handler(async ({ data, context }) => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) {
      throw new Error("AI is not configured for this project yet.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const blocked = await supabaseAdmin.from("ai_service_state").select("blocked_message").eq("id",1).maybeSingle();
    if(blocked.error) throw new Error("Could not check AI availability.");
    if(blocked.data) throw new Error(blocked.data.blocked_message);
    const usage=await context.supabase.rpc("consume_pdfcreature_ai_request");
    if(usage.error) throw new Error("Could not verify AI usage allowance.");
    if(!usage.data) throw new Error("AI usage limit reached: 20 requests per hour. Try again later.");
    const passages=relevantPassages(data.text,data.prompt ?? INSTRUCTIONS[data.task]);
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "X-Lovable-AIG-SDK": "fetch",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3.7-flash",
        stream: true,
        messages: [
          {
            role: "system",
            content: `You are the PDFCreature Docs assistant. ${INSTRUCTIONS[data.task]} Be accurate and never invent facts that are absent from the document.`,
          },
          ...(data.history ?? []),
          {
            role: "user",
            content: `${data.prompt ? `Request: ${data.prompt}\n\n` : ""}Document passages (cite passage numbers; state missing information):\n${passages}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { message?: string; error?: {message?:string;type?:string}; type?:string };
      const message = body.message ?? body.error?.message ?? (res.status===429 ? "AI rate limit reached. Please try again later." : `AI request failed (${res.status}).`);
      if(res.status===402 || res.status===403) {
        const saved=await supabaseAdmin.from("ai_service_state").upsert({id:1,blocked_message:message,blocked_kind:body.type ?? body.error?.type ?? String(res.status)});
        if(saved.error) throw new Error("AI access is blocked; could not store the paused state.");
      }
      throw new Error(message);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("The AI returned no response stream.");
    const decoder = new TextDecoder();
    let buffer = "";
    let output = "";
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          const event = JSON.parse(payload) as { error?: {message?: string}; choices?: {delta?: {content?: string; refusal?: string}}[] };
          if (event.error) throw new Error(event.error.message ?? "AI processing failed.");
          const delta = event.choices?.[0]?.delta;
          if (delta?.refusal) throw new Error(delta.refusal);
          output += delta?.content ?? "";
        }
      }
    } finally {
      await reader.cancel();
    }
    const content = output.trim();
    if (!content) throw new Error("The AI returned an empty response.");
    return { content };
  });
