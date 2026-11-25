import { z } from "zod";
import { conversationPrompts, educationalGuides, type ModuleKey } from "@/lib/demo-content";

export const runtime = "nodejs";

const requestSchema = z.object({
  module: z.enum(["autism", "dyslexia"]),
  intent: z.enum(["answer", "question"]).default("answer"),
  question: z.string().min(1).max(500),
  answer: z.string().max(4000),
  skipped: z.boolean().default(false),
  stepIndex: z.number().int().min(0).max(6),
  history: z.array(z.object({ role: z.enum(["assistant", "user"]), content: z.string().max(4000) })).max(12),
});

function demoReply(module: ModuleKey, intent: "answer" | "question", answer: string, skipped: boolean, promptTopic: string) {
  if (intent === "question") {
    const autismTerm = /autis|sensory|social|communicat/i.test(answer);
    const dyslexiaTerm = /dyslex|read|spell|letter|sound|learning/i.test(answer);
    const guideModule = autismTerm && !dyslexiaTerm ? "autism" : dyslexiaTerm && !autismTerm ? "dyslexia" : module;
    const guide = educationalGuides[guideModule];
    if (/diagnos|screen|does.*have|is.*autistic|is.*dyslex/i.test(answer)) {
      return "I can’t diagnose or determine whether someone has a condition. I can share general information and help organize observations, but a qualified professional is the right person to discuss an individual child’s development or learning. Would you like a general overview, or shall we continue with the current prompt?";
    }
    if (autismTerm || dyslexiaTerm || answer.trim().length > 0) {
      return `${guide.facts.join(" ")} This is general educational information, not an assessment. Source: ${guide.source}.`;
    }
    return `I can offer general ${module === "autism" ? "autism and developmental-support" : "reading and dyslexia"} information, but not individual assessment. ${guide.facts[0]} Source: ${guide.source}.`;
  }

  if (skipped) return `Of course—we can skip ${promptTopic.toLowerCase()}. I’ll leave it unanswered in your summary.`;
  const excerpt = answer.trim().replace(/\s+/g, " ").slice(0, 170);
  if (excerpt.length < answer.trim().length) return `Thank you. I’ve noted your response under “${promptTopic}”: “${excerpt}…” I’ll keep it descriptive rather than draw a conclusion. Let’s take the next question at your pace.`;
  if (/^(often|sometimes|rarely|usually|yes|no|not sure|varies|across|mostly)/i.test(excerpt)) {
    return `Thanks for choosing “${excerpt}.” I’ve recorded that as your response about ${promptTopic.toLowerCase()}. One answer by itself does not establish a pattern; we’ll simply note what you shared.`;
  }
  return `Thank you for sharing “${excerpt}.” I’ve noted it under “${promptTopic}” in your own words. Every family's experience is different, so this demo will organize observations without interpreting them.`;
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the conversation response and try again." }, { status: 400 });

  const { module, intent, question, answer, skipped, stepIndex, history } = parsed.data;
  const currentPrompt = conversationPrompts[module][stepIndex];
  if (intent === "answer" && !currentPrompt) return Response.json({ error: "This conversation is already complete." }, { status: 400 });
  const nextPrompt = intent === "question" ? null : (skipped || answer.trim() ? conversationPrompts[module][stepIndex + 1] ?? null : currentPrompt);
  const topic = currentPrompt?.topic ?? (module === "autism" ? "communication and development" : "reading and learning");
  const apiKey = process.env.AI_API_KEY;
  const endpoint = process.env.AI_API_URL;
  const model = process.env.AI_MODEL;

  if (!apiKey || !endpoint || !model) {
    return Response.json({ reply: demoReply(module, intent, answer, skipped, topic), nextPrompt, mode: "scripted-demo" });
  }

  try {
    const providerResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 420,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `You are a thoughtful, non-clinical caregiver support assistant in a prototype demonstration. Reply with a specific, clear acknowledgement of the user's actual message, not a generic repeated phrase. For intent=question, answer general educational questions in 2-4 plain-language sentences using only this safe reference material: ${educationalGuides[module].facts.join(" ")} Source: ${educationalGuides[module].source} (${educationalGuides[module].url}). If the question asks about an individual's condition, explain that you cannot assess or diagnose and suggest discussing it with a qualified professional. For intent=answer, reflect their words neutrally and briefly; do not infer meaning. Never diagnose, screen, classify, give risk percentages, claim clinical accuracy, or invent clinical advice. Do not request identifying information. This is not a validated instrument. Return strict JSON with one string field named reply only. Do not add a question; the application supplies the next prompt.` },
          { role: "user", content: JSON.stringify({ intent, module, currentQuestion: question, caregiverResponse: skipped ? "[skipped]" : answer, priorConversation: history.slice(-8) }) },
        ],
      }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!providerResponse.ok) throw new Error(`Provider returned ${providerResponse.status}`);
    const data = await providerResponse.json() as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error("Provider returned no content");
    const content = JSON.parse(raw) as { reply?: unknown };
    if (typeof content.reply !== "string" || content.reply.length > 700) throw new Error("Provider reply failed validation");
    return Response.json({ reply: content.reply, nextPrompt, mode: "provider" });
  } catch {
    return Response.json({ reply: demoReply(module, intent, answer, skipped, topic), nextPrompt, mode: "scripted-demo" });
  }
}

export type ConversationModule = ModuleKey;