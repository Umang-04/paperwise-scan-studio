import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
  .inputValidator((data: unknown) => askSchema.parse(data))
  .handler(async ({ data }) => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) {
      throw new Error("AI is not configured for this project yet.");
    }

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You are the PDFCreature Docs assistant. ${INSTRUCTIONS[data.task]} Be accurate and never invent facts that are absent from the document.`,
          },
          {
            role: "user",
            content: `${data.prompt ? `Request: ${data.prompt}\n\n` : ""}Document text:\n${data.text.slice(0, 40_000)}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(
        res.status === 429
          ? "AI rate limit reached. Please try again in a moment."
          : `AI request failed (${res.status}): ${detail.slice(0, 200)}`,
      );
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("The AI returned an empty response.");
    return { content };
  });
