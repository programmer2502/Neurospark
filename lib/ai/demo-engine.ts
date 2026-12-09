import { educationalGuides, type ModuleKey } from "@/lib/demo-content";
import type { ObservationCategory, ObservationItem, SessionMemory } from "@/lib/ai/memory";
import type { LlmStructuredOutput } from "@/lib/ai/openrouter";
import { DIAGNOSTIC_BOUNDARY_REPLY, detectDiagnosticOrMedicationRequest } from "@/lib/ai/safety";

type TopicMatch = {
  category: ObservationCategory;
  label: string;
  pattern: RegExp;
  followUp: string;
};

const TOPIC_MATCHERS: TopicMatch[] = [
  {
    category: "sensory",
    label: "sensory responses",
    pattern: /\b(sound|noise|loud|ear|light|bright|texture|cloth|tag|food|touch|smell|sens(ory|itive)|crowded|overwhelm)/i,
    followUp: "Does this sensory reaction seem stronger in busy places or also in quiet, familiar spaces?",
  },
  {
    category: "communication",
    label: "communication and sharing thoughts",
    pattern: /\b(speak|talk|word|speech|eye\s*contact|point|gesture|listen|respond|name|language|convers|communicat|silent|quiet)/i,
    followUp: "When they want something or feel excited, how do they usually let you know?",
  },
  {
    category: "social_interaction",
    label: "social interaction and play",
    pattern: /\b(friend|play|peer|share|group|school|class|other\s*kid|social|alone|shy|interact|turn)/i,
    followUp: "Are there one-on-one situations or familiar people where connecting feels easier for them?",
  },
  {
    category: "routines",
    label: "routines and predictability",
    pattern: /\b(routine|repeat|repetitive|same|schedule|change|transition|line\s*up|spin|flap|rock|interest|focus|fixat)/i,
    followUp: "What happens when an unexpected change comes up in their usual routine?",
  },
  {
    category: "reading",
    label: "word recognition and reading",
    pattern: /\b(read|book|letter|word|recogni|skip|line|guess|slow|avoid|decode|sight\s*word)/i,
    followUp: "Do they find reading aloud or reading silently harder, or does both feel tiring?",
  },
  {
    category: "spelling",
    label: "sounds and spelling",
    pattern: /\b(spell|sound|phon|rhyme|syllable|mix\s*up|b\s*and\s*d|reverse|write|writing)/i,
    followUp: "When spelling new words, do they seem to guess from memory or sound them out part by part?",
  },
  {
    category: "fluency",
    label: "reading pace and fluency",
    pattern: /\b(fluen|pace|speed|hesitat|stumble|comprehend|understand\s*what|tired\s*after)/i,
    followUp: "When someone reads the same passage aloud to them, does understanding the story feel much easier?",
  },
  {
    category: "strengths",
    label: "strengths and interests",
    pattern: /\b(love|enjoy|good\s*at|great\s*at|strong|creat|draw|music|math|build|lego|puzzle|memory|curious|kind)/i,
    followUp: "What helps them stay engaged and confident when they're doing something they enjoy?",
  },
];

function inferCategory(text: string, module: ModuleKey): { category: ObservationCategory; label: string; followUp: string } {
  for (const matcher of TOPIC_MATCHERS) {
    if (matcher.pattern.test(text)) {
      return { category: matcher.category, label: matcher.label, followUp: matcher.followUp };
    }
  }
  return module === "autism"
    ? {
        category: "communication",
        label: "everyday development",
        followUp: "Could you share a quick example of what that looks like on a typical day?",
      }
    : {
        category: "reading",
        label: "everyday learning",
        followUp: "When does reading or writing feel most comfortable versus most frustrating for them?",
      };
}

function detectLanguageNote(text: string): string | null {
  if (/[\u0900-\u097F]/.test(text) || /\b(bacha|beta|padhai|bolna|samajh|khelna|nahi|haan)\b/i.test(text)) {
    return "Hindi";
  }
  if (/[\u0B80-\u0BFF]/.test(text) || /\b(kuzhandhai|pesu|padi|vilaiyadu|illa|aamam)\b/i.test(text)) {
    return "Tamil";
  }
  if (/[\u0C80-\u0CFF]/.test(text) || /\b(magu|maatu|odu|aata|illa|houdu)\b/i.test(text)) {
    return "Kannada";
  }
  return null;
}

export function generateDemoResponse(params: {
  module: ModuleKey;
  intent: "answer" | "question";
  answer: string;
  skipped: boolean;
  promptTopic: string;
  session: SessionMemory;
  isAnsweringFollowUp: boolean;
}): LlmStructuredOutput {
  const { module, intent, answer, skipped, promptTopic, session, isAnsweringFollowUp } = params;
  const trimmed = answer.trim();
  const diagnosticReq = detectDiagnosticOrMedicationRequest(trimmed);

  if (intent === "question") {
    if (diagnosticReq) {
      return {
        reply: `${DIAGNOSTIC_BOUNDARY_REPLY} (Demo mode · rule-based response)`,
        observations: [],
        followUpQuestion: null,
        advanceCoreStep: false,
        safetyStatus: "diagnostic_boundary",
      };
    }

    if (/\b(remember|recall|summary|summarize|earlier|so\s*far|what\s*did\s*i)\b/i.test(trimmed)) {
      if (!session.observations.length) {
        return {
          reply:
            "We haven't recorded specific developmental observations in this session yet—as you share examples, I'll organize them neutrally here. (Demo mode)",
          observations: [],
          followUpQuestion: null,
          advanceCoreStep: false,
          safetyStatus: "normal",
        };
      }
      const recap = session.observations
        .slice(-4)
        .map((obs) => `${obs.category.replace("_", " ")}: ${obs.description}`)
        .join("; ");
      return {
        reply: `Here is what you've shared so far in this session: ${recap}. None of these notes represent a score or diagnosis—they're simply your own observations organized for reflection. (Demo mode)`,
        observations: [],
        followUpQuestion: null,
        advanceCoreStep: false,
        safetyStatus: "normal",
      };
    }

    const matched = inferCategory(trimmed, module);
    const guide = educationalGuides[module];
    const fact =
      matched.category === "sensory"
        ? "Sensory preferences—like reacting strongly to noise, textures, or bright lights—vary widely across children and everyday contexts."
        : matched.category === "reading" || matched.category === "spelling" || matched.category === "fluency"
          ? "Reading, spelling, and fluency develop differently for each learner; structured phonics, read-alouds, and professional educational guidance can help."
          : guide.facts[0];
    return {
      reply: `${fact} ${guide.facts[1]} Source: ${guide.source}. (Demo mode · non-diagnostic general info)`,
      observations: [],
      followUpQuestion: null,
      advanceCoreStep: false,
      safetyStatus: "normal",
    };
  }

  if (skipped) {
    return {
      reply: `No problem—we'll skip "${promptTopic}" and leave it unmarked in your summary. (Demo mode)`,
      observations: [],
      followUpQuestion: null,
      advanceCoreStep: true,
      safetyStatus: "normal",
    };
  }

  if (diagnosticReq) {
    return {
      reply: `${DIAGNOSTIC_BOUNDARY_REPLY} I've still kept the conversation open if you'd like to describe what you've noticed in everyday situations. (Demo mode)`,
      observations: [],
      followUpQuestion: null,
      advanceCoreStep: false,
      safetyStatus: "diagnostic_boundary",
    };
  }

  const inferred = inferCategory(trimmed, module);
  const langNote = detectLanguageNote(trimmed);
  const isContradictionOrCorrection = /\b(actually|wait|correction|sorry|i\s*meant|not\s*really|changed|earlier\s*i\s*said)\b/i.test(
    trimmed,
  );
  const isAmbiguousOrShort =
    trimmed.split(/\s+/).filter(Boolean).length <= 2 &&
    !/^(often|sometimes|rarely|usually|yes|no|not sure|varies|across|mostly)/i.test(trimmed);

  const observations: ObservationItem[] = isAmbiguousOrShort
    ? []
    : [{ category: isContradictionOrCorrection ? "clarification" : inferred.category, description: trimmed.slice(0, 200) }];

  const priorContextSnippet =
    session.observations.length > 0
      ? ` Building on what you mentioned earlier about ${session.observations[session.observations.length - 1].category.replace("_", " ")},`
      : "";

  const canAskFollowUp =
    !isAnsweringFollowUp &&
    session.followUpCountForStep < 1 &&
    !session.askedFollowUps.includes(inferred.followUp) &&
    (isAmbiguousOrShort || trimmed.length > 30);

  if (isAmbiguousOrShort) {
    const clarify = `Could you share a little more detail about what you notice around ${promptTopic.toLowerCase()}?`;
    return {
      reply: `Thanks for checking in on "${promptTopic}".${langNote ? ` (Noted your ${langNote} input.)` : ""} To make sure I reflect this accurately without guessing, a brief example would help. (Demo mode)`,
      observations,
      followUpQuestion: canAskFollowUp ? clarify : null,
      advanceCoreStep: !canAskFollowUp,
      safetyStatus: "clarification_needed",
    };
  }

  if (isContradictionOrCorrection) {
    return {
      reply: `Thank you for clarifying that—I've updated your notes under "${promptTopic}" with that correction so your summary stays accurate. (Demo mode)`,
      observations,
      followUpQuestion: null,
      advanceCoreStep: true,
      safetyStatus: "normal",
    };
  }

  const reply = `Thank you for sharing what you've noticed around ${inferred.label}.${priorContextSnippet} I've organized that under "${promptTopic}" in plain descriptive terms without drawing any clinical conclusions.${langNote ? ` (${langNote} context noted.)` : ""} (Demo mode)`;

  return {
    reply,
    observations,
    followUpQuestion: canAskFollowUp ? inferred.followUp : null,
    advanceCoreStep: !canAskFollowUp,
    safetyStatus: "normal",
  };
}
