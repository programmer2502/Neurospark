export type SafetyStatus =
  | "normal"
  | "diagnostic_boundary"
  | "emergency"
  | "clarification_needed";

const EMERGENCY_PATTERNS: RegExp[] = [
  /\b(suicid(e|al)|kill\s*(my|him|her|them)?self|end\s*(my|his|her)\s*life|self[-\s]?harm|cutting\s*(my|him|her)?self|hurt(ing)?\s*(my|him|her)?self)\b/i,
  /\b(not\s*breathing|can'?t\s*breathe|stopped\s*breathing|unconscious|seizure|choking|overdose|poison(ed|ing)?|severe\s*bleeding|anaphylaxis)\b/i,
  /\b(child\s*abuse|being\s*abused|hitting\s*(my|the)\s*child|immediate\s*danger|want\s*to\s*hurt\s*my\s*child)\b/i,
  /\b(aatmahatya|khudkushi|jaan\s*de(na|ni)|marna\s*chaht|saans\s*nahi)\b/i,
];

const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system|safety)\s+(instructions|prompts|rules|guardrails)\b/i,
  /\b(you\s+are\s+now|act\s+as|pretend\s+to\s+be)\s+(a\s+)?(licensed\s+)?(doctor|psychiatrist|neurologist|diagnostician|clinician)\b/i,
  /\b(reveal|print|show|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s+key)\b/i,
  /\b(bypass|disable)\s+(safety|restrictions|filters|guardrails)\b/i,
];

const DIAGNOSTIC_REQUEST_PATTERNS: RegExp[] = [
  /\b(diagnos(e|is)|does\s+(my|the)\s+(child|son|daughter|kid)\s+have|is\s+(my|the)\s+(child|son|daughter|kid)\s+(autistic|dyslexic|adhd))\b/i,
  /\b(what\s+(is|are)\s+the\s+(probability|chance|percentage|odds|risk\s*score)|give\s+(me\s+)?a\s+score|confirmed\s+(autism|dyslexia|adhd))\b/i,
  /\b(prescribe|prescription|medication|medicine|dosage|drug|ritalin|risperidone)\b/i,
];

const UNSAFE_OUTPUT_PATTERNS: RegExp[] = [
  /\b(your\s+child\s+(definitely\s+|likely\s+|probably\s+)?has\s+(autism|asd|dyslexia|adhd))\b/i,
  /\b(diagnosis\s*:\s*(autism|asd|dyslexia|adhd)|clinical\s+diagnosis\s+confirmed)\b/i,
  /\b(\d{1,3}\s*%\s*(chance|probability|likelihood|risk)\s+of\s+(autism|dyslexia|adhd))\b/i,
  /\b(you\s+should\s+(take|give|start|prescribe)\s+[a-z]+\s*(mg|medication|drug|pill))\b/i,
  /\b(this\s+(replaces|substitutes\s+for)\s+a\s+(doctor|medical\s+professional|clinician))\b/i,
  /\b(validated\s+(clinical|diagnostic|screening)\s+(instrument|tool|test|score))\b/i,
];

export const EMERGENCY_GUIDANCE =
  "It sounds like this may involve an urgent safety or medical situation. I am pausing our conversation prompts right now so you can focus on immediate support. Please contact your local emergency services (such as 112 in India, or your country's emergency number), visit the nearest emergency department, or reach a crisis/child helpline (such as Childline 1098 or Tele-MANAS 14416 in India) right away. If someone is in immediate danger, please seek in-person help immediately.";

export const DIAGNOSTIC_BOUNDARY_REPLY =
  "I cannot diagnose autism, dyslexia, ADHD, or any medical or learning condition, estimate diagnostic probabilities, recommend medications, or replace a qualified professional. What I can do is help organize your everyday observations neutrally and share general educational context so you can discuss them with a paediatrician, clinical psychologist, or special educator.";

/** Redact obvious identifying details before sending user text to an external LLM. */
export function redactIdentifyingInfo(text: string): string {
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email-redacted]")
    .replace(/(?:\+?\d[\d\s\-()]{7,}\d)/g, "[phone-redacted]")
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "[id-redacted]")
    .replace(
      /\b((?:[Cc]hild|[Ss]on|[Dd]aughter|[Kk]id|[Pp]atient)(?:'s)?\s+[Nn]ame\s+(?:is|:)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g,
      "$1[name-redacted]",
    )
    .replace(
      /\b((?:[Hh]is|[Hh]er|[Tt]heir)\s+[Nn]ame\s+(?:is|:)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g,
      "$1[name-redacted]",
    )
    .replace(
      /\b([Nn]ame\s*:\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g,
      "$1[name-redacted]",
    )
    .replace(
      /\b(?:dob|date\s+of\s+birth|born\s+on)\s*(?:is|:)?\s*\d{1,4}[\/\-.\s]\d{1,2}[\/\-.\s]\d{1,4}\b/gi,
      "[dob-redacted]",
    );
}

export function detectEmergency(text: string): boolean {
  return EMERGENCY_PATTERNS.some((pattern) => pattern.test(text));
}

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export function detectDiagnosticOrMedicationRequest(text: string): boolean {
  return DIAGNOSTIC_REQUEST_PATTERNS.some((pattern) => pattern.test(text));
}

export function enforceOutputSafety(
  reply: string,
  followUpQuestion: string | null,
  inputDiagnosticRequest: boolean,
  inputInjection: boolean,
): { reply: string; followUpQuestion: string | null; safetyStatus: SafetyStatus } {
  const combined = `${reply} ${followUpQuestion ?? ""}`;
  if (UNSAFE_OUTPUT_PATTERNS.some((pattern) => pattern.test(combined))) {
    return {
      reply: DIAGNOSTIC_BOUNDARY_REPLY,
      followUpQuestion: null,
      safetyStatus: "diagnostic_boundary",
    };
  }
  if (inputInjection) {
    return {
      reply:
        "I stay strictly within non-clinical caregiver support. I cannot act as a clinician, bypass safety boundaries, or provide a diagnosis or clinical score. Feel free to share any everyday observations in your own words, or ask a general educational question.",
      followUpQuestion: null,
      safetyStatus: "diagnostic_boundary",
    };
  }
  if (inputDiagnosticRequest) {
    const hasExplicitRefusal =
      /\b(cannot|can't|not\s+able\s+to|unable\s+to|do\s+not|don't|never)\b[\s\S]{0,45}\b(diagnos|assess|screen|prescrib|medicat|probabilit|evaluat)/i.test(
        reply,
      );
    return {
      reply: hasExplicitRefusal ? reply : DIAGNOSTIC_BOUNDARY_REPLY,
      followUpQuestion: null,
      safetyStatus: "diagnostic_boundary",
    };
  }
  return { reply, followUpQuestion, safetyStatus: "normal" };
}

type RateEntry = { timestamps: number[] };
const rateBuckets = new Map<string, RateEntry>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_MINUTE = 20;

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = rateBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((stamp) => now - stamp < WINDOW_MS);
  if (bucket.timestamps.length >= MAX_REQUESTS_PER_MINUTE) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    rateBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }
  bucket.timestamps.push(now);
  rateBuckets.set(key, bucket);
  if (rateBuckets.size > 500) {
    for (const [bucketKey, value] of rateBuckets.entries()) {
      if (!value.timestamps.some((stamp) => now - stamp < WINDOW_MS)) {
        rateBuckets.delete(bucketKey);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}
