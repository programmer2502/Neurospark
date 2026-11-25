import { z } from "zod";
import { conversationTopics, type ModuleKey } from "@/lib/demo-content";

export const runtime = "nodejs";

const requestSchema = z.object({
  module: z.enum(["autism", "dyslexia"]),
  question: z.string().min(1).max(500),
  answer: z.string().max(4000),
  skipped: z.boolean().default(false),
  stepIndex: z.number().int().min(0).max(5),
  history: z.array(z.object({ role: z.enum(["assistant", "user"]), content: z.string().max(4000) })).max(12),
});

const safeReply = "Thank you for sharing that with me. Every family's experience is different, and there is no need to reach a conclusion here.";

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the conversation response and try again." }, { status: 400 });

  const { module, question, answer, skipped, stepIndex, history } = parsed.data;
  const nextQuestion = conversationTopics[module][stepIndex + 1] ?? null;
  const apiKey = process.env.AI_API_KEY;
  const endpoint = process.env.AI_API_URL;
  const model = process.env.AI_MODEL;

  if (!apiKey || !endpoint || !model) {
    return Response.json({ reply: skipped ? "Of course. We can leave that topic out." : safeReply, nextQuestion, mode: "scripted-demo" });
  }

  try {
    const providerResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 300,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You are a warm, non-clinical caregiver support assistant in a prototype demonstration. You are not a medical professional. Never diagnose, screen, classify, give risk percentages, infer a condition, or invent professional advice. Be brief and empathetic, ask at most one neutral follow-up question, and do not repeat any previous question. Do not request names, birth dates, schools, or identifying information. Respect skipped answers. Return only JSON with string fields reply and nextQuestion; nextQuestion must be null if the supplied next prompt is null, otherwise use the supplied next prompt exactly. Keep the answer nonjudgmental and do not interpret a few observations." },
          { role: "user", content: JSON.stringify({ module, currentQuestion: question, caregiverResponse: skipped ? "[skipped]" : answer, priorConversation: history.slice(-8), nextPrompt: nextQuestion }) },
        ],
      }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!providerResponse.ok) throw new Error(`Provider returned ${providerResponse.status}`);
    const data = await providerResponse.json() as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error("Provider returned no content");
    const content = JSON.parse(raw) as { reply?: unknown; nextQuestion?: unknown };
    if (typeof content.reply !== "string" || content.reply.length > 700) throw new Error("Provider reply failed validation");
    if (nextQuestion === null ? content.nextQuestion !== null : typeof content.nextQuestion !== "string" || content.nextQuestion.length > 500) throw new Error("Provider follow-up failed validation");
    return Response.json({ reply: content.reply, nextQuestion, mode: "provider" });
  } catch {
    return Response.json({ reply: skipped ? "Of course. We can leave that topic out." : safeReply, nextQuestion, mode: "scripted-demo" });
  }
}

export type ConversationModule = ModuleKey;