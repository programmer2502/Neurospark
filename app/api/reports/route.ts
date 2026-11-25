import { z } from "zod";

export const runtime = "nodejs";

const reportSchema = z.object({
  module: z.enum(["autism", "dyslexia"]).nullable(),
  topics: z.array(z.string().max(300)).max(12),
  responses: z.array(z.string().max(4000)).max(12),
});

function safePdfText(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function createPdf(lines: string[]) {
  const printable = lines.flatMap((line) => {
    const safe = safePdfText(line);
    const chunks: string[] = [];
    for (let index = 0; index < safe.length; index += 92) chunks.push(safe.slice(index, index + 92));
    return chunks.length ? chunks : [""];
  }).slice(0, 51);
  const text = ["BT", "/F1 10 Tf", "50 790 Td", "14 TL", ...printable.map((line) => `(${line}) Tj T*`), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${new TextEncoder().encode(text).length} >>\nstream\n${text}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n%NS\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export async function POST(request: Request) {
  const parsed = reportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Report details are invalid." }, { status: 400 });
  const { module, topics, responses } = parsed.data;
  const lines = [
    "NEUROSPARK | DESCRIPTIVE DEMONSTRATION SUMMARY",
    `Generated: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (Asia/Kolkata)`,
    `Module: ${module === "dyslexia" ? "Reading and learning experiences" : "Communication and social-development observations"}`,
    "",
    "DEMO OUTPUT - NOT A VALIDATED SCREENING RESULT",
    "This tool does not diagnose. Please consult a qualified professional (paediatrician, psychologist, or special educator).",
    "This report repeats only caregiver-provided text and does not interpret it.",
    "",
    "TOPICS AND RESPONSES",
  ];
  topics.forEach((topic, index) => {
    lines.push(`${index + 1}. ${topic}`);
    lines.push(responses[index] && responses[index] !== "Skipped by caregiver" ? responses[index] : responses[index] === "Skipped by caregiver" ? "Skipped by caregiver." : "Not answered in this conversation.");
    lines.push("");
  });
  lines.push("Follow-up: Consider discussing questions with a qualified paediatrician, psychologist, or special educator.");
  lines.push("No names are included. Prototype demonstration only; not medical advice.");
  const bytes = createPdf(lines);
  return new Response(bytes, { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="neurospark-demo-summary.pdf"', "Cache-Control": "no-store", "Content-Length": String(bytes.length) } });
}