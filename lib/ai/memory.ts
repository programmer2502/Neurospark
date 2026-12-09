import type { ModuleKey } from "@/lib/demo-content";

export const OBSERVATION_CATEGORIES = [
  "communication",
  "social_interaction",
  "sensory",
  "routines",
  "reading",
  "spelling",
  "fluency",
  "strengths",
  "context",
  "clarification",
  "other",
] as const;

export type ObservationCategory = (typeof OBSERVATION_CATEGORIES)[number];

export type ObservationItem = {
  category: ObservationCategory;
  description: string;
};

export type CoreResponseRecord = {
  stepIndex: number;
  topic: string;
  answer: string;
};

export type MemoryTurn = {
  role: "assistant" | "user";
  content: string;
};

export type SessionMemory = {
  sessionId: string;
  module: ModuleKey;
  stepIndex: number;
  followUpCountForStep: number;
  askedFollowUps: string[];
  observations: ObservationItem[];
  coreResponses: CoreResponseRecord[];
  rollingSummary: string;
  recentTurns: MemoryTurn[];
  updatedAt: number;
};

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 300;
const MAX_RECENT_TURNS = 8;

const sessionStore = new Map<string, SessionMemory>();

function pruneExpiredSessions(now: number) {
  for (const [id, session] of sessionStore.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      sessionStore.delete(id);
    }
  }
  if (sessionStore.size > MAX_SESSIONS) {
    const oldest = [...sessionStore.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    for (const [id] of oldest.slice(0, sessionStore.size - MAX_SESSIONS)) {
      sessionStore.delete(id);
    }
  }
}

export function getOrCreateSession(sessionId: string, module: ModuleKey): SessionMemory {
  const now = Date.now();
  pruneExpiredSessions(now);
  const existing = sessionStore.get(sessionId);
  if (existing && existing.module === module) {
    existing.updatedAt = now;
    return existing;
  }
  const created: SessionMemory = {
    sessionId,
    module,
    stepIndex: 0,
    followUpCountForStep: 0,
    askedFollowUps: [],
    observations: [],
    coreResponses: [],
    rollingSummary: "",
    recentTurns: [],
    updatedAt: now,
  };
  sessionStore.set(sessionId, created);
  return created;
}

export function clearSessionMemory(sessionId: string): boolean {
  return sessionStore.delete(sessionId);
}

export function mergeObservations(
  existing: ObservationItem[],
  incoming: ObservationItem[],
): ObservationItem[] {
  const next = [...existing];
  for (const item of incoming) {
    const normalized = item.description.trim();
    if (!normalized) continue;
    const duplicate = next.some(
      (entry) =>
        entry.category === item.category &&
        entry.description.toLowerCase() === normalized.toLowerCase(),
    );
    if (!duplicate) {
      next.push({ category: item.category, description: normalized.slice(0, 260) });
    }
  }
  return next.slice(-24);
}

export function updateRollingSummary(
  session: SessionMemory,
  turns: MemoryTurn[],
): void {
  const trimmedTurns = turns.slice(-20);
  if (trimmedTurns.length <= MAX_RECENT_TURNS) {
    session.recentTurns = trimmedTurns;
    return;
  }
  const olderTurns = trimmedTurns.slice(0, trimmedTurns.length - MAX_RECENT_TURNS);
  const userPoints = olderTurns
    .filter((turn) => turn.role === "user")
    .map((turn) => turn.content.replace(/\s+/g, " ").trim().slice(0, 120))
    .filter(Boolean);
  const obsSummary = session.observations
    .slice(0, 8)
    .map((obs) => `[${obs.category}] ${obs.description}`)
    .join("; ");
  const merged = [obsSummary, userPoints.slice(-4).join(" | ")].filter(Boolean).join(" — ");
  session.rollingSummary = merged.slice(0, 700);
  session.recentTurns = trimmedTurns.slice(-MAX_RECENT_TURNS);
}

export function hydrateSessionFromClient(
  session: SessionMemory,
  clientData: {
    stepIndex: number;
    coreResponses?: CoreResponseRecord[];
    observations?: ObservationItem[];
    askedFollowUps?: string[];
    history?: MemoryTurn[];
  },
): void {
  if (!session.coreResponses.length && clientData.coreResponses?.length) {
    session.coreResponses = clientData.coreResponses.slice(0, 7);
  }
  if (!session.observations.length && clientData.observations?.length) {
    session.observations = mergeObservations([], clientData.observations);
  }
  if (!session.askedFollowUps.length && clientData.askedFollowUps?.length) {
    session.askedFollowUps = clientData.askedFollowUps.slice(-14);
  }
  session.stepIndex = clientData.stepIndex;
  if (clientData.history?.length) {
    updateRollingSummary(session, clientData.history);
  }
  session.updatedAt = Date.now();
}
