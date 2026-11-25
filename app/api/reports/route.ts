import { z } from "zod";
import { conversationPrompts } from "@/lib/demo-content";

export const runtime = "nodejs";

const reportSchema = z.object({
  module: z.enum(["autism", "dyslexia"]),
  responses: z.array(z.string().max(1200)).max(12),
});

type ReportLine = { text: string; style?: "title" | "heading" | "body" | "muted" | "bullet" };

function safePdfText(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapLine(text: string, limit = 88) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (word.length > limit) {
      if (line) lines.push(line);
      line = "";
      for (let index = 0; index < word.length; index += limit) lines.push(word.slice(index, index + limit));
      continue;
    }
    if (line && `${line} ${word}`.length > limit) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function createPdf(lines: ReportLine[]) {
  const expanded = lines.flatMap((line) => wrapLine(line.text).map((text) => ({ text, style: line.style ?? "body" as const })));
  const pages: typeof expanded[] = [];
  for (let index = 0; index < expanded.length; index += 43) pages.push(expanded.slice(index, index + 43));
  if (!pages.length) pages.push([]);

  const objects: string[] = [""]; // object 1 is filled with the catalog after page IDs are known
  const pageIds: number[] = [];
  const contentIds: number[] = [];
  objects.push(""); // 2: pages tree
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); // 3
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); // 4

  pages.forEach((page, pageIndex) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    contentIds.push(contentId);
    const commands = ["BT", "50 790 Td"];
    page.forEach((line) => {
      const isHeading = line.style === "title" || line.style === "heading";
      const size = line.style === "title" ? 17 : line.style === "heading" ? 12 : line.style === "muted" ? 8 : 9.5;
      const color = line.style === "muted" ? "0.38 0.46 0.56 rg" : "0.10 0.17 0.25 rg";
      commands.push(isHeading ? "/F2 Tf" : "/F1 Tf", `${size} Tf`, color, `(${safePdfText(line.text)}) Tj`, "0 -15 Td");
    });
    commands.push("ET", "BT", "/F1 8 Tf", "0.45 0.5 0.56 rg", "50 28 Td", `(NeuroSpark demo report | Page ${pageIndex + 1} of ${pages.length}) Tj`, "ET");
    const content = commands.join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`);
  });

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  let pdf = "%PDF-1.4\n%NS\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export async function POST(request: Request) {
  const parsed = reportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Report details are invalid." }, { status: 400 });

  const { module, responses } = parsed.data;
  const prompts = conversationPrompts[module];
  const answered = responses.filter((response) => response.trim() && response !== "Skipped by caregiver").length;
  const skipped = responses.filter((response) => response === "Skipped by caregiver").length;
  const unanswered = Math.max(0, prompts.length - responses.length);
  const kindCounts = prompts.reduce<Record<string, number>>((counts, prompt, index) => {
    const response = responses[index];
    if (response?.trim() && response !== "Skipped by caregiver") counts[prompt.kind] = (counts[prompt.kind] ?? 0) + 1;
    return counts;
  }, {});

  const lines: ReportLine[] = [
    { text: "NEUROSPARK", style: "title" },
    { text: "Caregiver conversation summary | Demonstration report", style: "muted" },
    { text: `Generated: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (Asia/Kolkata)` },
    { text: `Topic: ${module === "autism" ? "Communication and social-development observations" : "Reading and learning experiences"}` },
    { text: "" },
    { text: "DEMO OUTPUT - NOT A VALIDATED SCREENING RESULT", style: "heading" },
    { text: "This tool does not diagnose. Please consult a qualified professional (paediatrician, psychologist, or special educator).", style: "body" },
    { text: "This report organizes caregiver-provided responses only; it is not medical advice or an assessment.", style: "muted" },
    { text: "" },
    { text: "Descriptive overview", style: "heading" },
    { text: `Prompts answered: ${answered} of ${prompts.length}` },
    { text: `Skipped: ${skipped}` },
    { text: `Not reached: ${unanswered}` },
    { text: "Response formats (counts of answered prompts only):", style: "body" },
    { text: `Multiple-choice selections: ${kindCounts.choice ?? 0}`, style: "bullet" },
    { text: `Short responses: ${kindCounts.short ?? 0}`, style: "bullet" },
    { text: `Paragraph responses: ${kindCounts.paragraph ?? 0}`, style: "bullet" },
    { text: "These are conversation-completion counts, not symptom counts, scores, probabilities, or clinical measures.", style: "muted" },
    { text: "" },
    { text: "Observations by topic", style: "heading" },
  ];

  prompts.forEach((prompt, index) => {
    const response = responses[index];
    const displayed = !response ? "Not reached in this conversation." : response === "Skipped by caregiver" ? "Skipped by caregiver." : response;
    const format = prompt.kind === "choice" ? "Multiple-choice" : prompt.kind === "short" ? "Short response" : "Paragraph response";
    lines.push({ text: `${index + 1}. ${prompt.topic} (${format})`, style: "heading" });
    lines.push({ text: prompt.question, style: "muted" });
    lines.push({ text: displayed, style: "body" });
    lines.push({ text: "" });
  });

  lines.push(
    { text: "Understanding this report", style: "heading" },
    { text: "The topics above are demonstration conversation prompts, not validated screening questions. A response, selection, or skipped item does not indicate a condition.", style: "body" },
    { text: "General information is available from qualified health and education professionals. Consider bringing your questions to a paediatrician, psychologist, or special educator.", style: "body" },
    { text: "No name was requested or added to this report. Prototype demonstration only.", style: "muted" },
    { text: "DEMO OUTPUT - NOT A VALIDATED SCREENING RESULT", style: "heading" },
  );

  const bytes = createPdf(lines);
  return new Response(bytes, { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="neurospark-demo-summary.pdf"', "Cache-Control": "no-store", "Content-Length": String(bytes.length) } });
}
