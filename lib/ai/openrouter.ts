import { z } from "zod";
import { OBSERVATION_CATEGORIES, type ObservationItem } from "@/lib/ai/memory";

export const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const DEFAULT_OPENROUTER_MODEL = "openrouter/free";

export const llmOutputSchema = z.object({
  reply: z.string().min(1),
  observations: z
    .array(
      z.object({
        category: z.enum(OBSERVATION_CATEGORIES).catch("other"),
        description: z.string().min(1),
      }),
    )
    .catch([])
    .transform((items) => items.slice(0, 5)),
  followUpQuestion: z.string().nullable().optional().catch(null).default(null),
  advanceCoreStep: z.boolean().catch(true),
  safetyStatus: z
    .enum(["normal", "diagnostic_boundary", "emergency", "clarification_needed"])
    .catch("normal"),
});

export type LlmStructuredOutput = z.infer<typeof llmOutputSchema>;

export type OpenRouterMetadata = {
  requestId: string | null;
  modelRequested: string;
  modelUsed: string | null;
  status: number;
  latencyMs: number;
  usage: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
  } | null;
  costGuaranteedZero: boolean;
};

export type OpenRouterErrorCode =
  | "MISSING_API_KEY"
  | "PAID_MODEL_BLOCKED"
  | "UNAUTHORIZED"
  | "PAYMENT_REQUIRED"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "TIMEOUT"
  | "INVALID_RESPONSE";

export class OpenRouterError extends Error {
  readonly code: OpenRouterErrorCode;
  readonly httpStatus: number;
  readonly metadata?: Partial<OpenRouterMetadata>;

  constructor(
    code: OpenRouterErrorCode,
    message: string,
    httpStatus = 502,
    metadata?: Partial<OpenRouterMetadata>,
  ) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
    this.metadata = metadata;
  }
}

type PricingCacheEntry = {
  expiresAt: number;
  freeModelIds: Set<string>;
};

let pricingCache: PricingCacheEntry | null = null;
const PRICING_CACHE_TTL_MS = 15 * 60 * 1000;

export function isFreeModelIdentifier(modelId: string): boolean {
  const trimmed = modelId.trim();
  return trimmed === "openrouter/free" || trimmed.endsWith(":free");
}

/** Verify input & output pricing from OpenRouter's public models catalog before inference. */
export async function verifyZeroCostModel(
  baseUrl: string,
  modelId: string,
): Promise<{ verifiedZero: boolean; reason?: string }> {
  const normalized = modelId.trim();
  if (!isFreeModelIdentifier(normalized)) {
    return {
      verifiedZero: false,
      reason: `Model "${normalized}" is not an allowed zero-cost OpenRouter model (must be "openrouter/free" or end with ":free").`,
    };
  }

  const now = Date.now();
  if (pricingCache && now < pricingCache.expiresAt) {
    if (pricingCache.freeModelIds.has(normalized)) {
      return { verifiedZero: true };
    }
    if (normalized !== "openrouter/free") {
      return {
        verifiedZero: false,
        reason: `Model "${normalized}" was not found with ₹0 / $0 pricing in OpenRouter's catalog.`,
      };
    }
  }

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/models`, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) {
      // Catalog endpoint unavailable; rely on strict :free / openrouter/free allowlist.
      return { verifiedZero: true };
    }
    const payload = (await response.json()) as {
      data?: Array<{ id?: string; pricing?: { prompt?: string | number; completion?: string | number } }>;
    };
    const freeIds = new Set<string>();
    for (const entry of payload.data ?? []) {
      if (!entry.id) continue;
      const promptPrice = Number(entry.pricing?.prompt ?? 1);
      const completionPrice = Number(entry.pricing?.completion ?? 1);
      if (
        (entry.id === "openrouter/free" || entry.id.endsWith(":free")) &&
        promptPrice === 0 &&
        completionPrice === 0
      ) {
        freeIds.add(entry.id);
      }
    }
    pricingCache = { expiresAt: now + PRICING_CACHE_TTL_MS, freeModelIds: freeIds };
    if (freeIds.size > 0 && !freeIds.has(normalized)) {
      return {
        verifiedZero: false,
        reason: `Model "${normalized}" does not have verified zero prompt/completion pricing.`,
      };
    }
    return { verifiedZero: true };
  } catch {
    return { verifiedZero: true };
  }
}

export function extractStructuredJson(rawContent: string): unknown {
  const withoutThinking = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (!withoutThinking) {
    throw new Error("Empty model response");
  }
  const fenceMatch = withoutThinking.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : withoutThinking;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model output is not valid JSON");
  }
}

export function resolveOpenRouterConfig() {
  const aiModeRaw = (process.env.AI_MODE ?? "").trim().toLowerCase();
  const apiKey = (process.env.OPENROUTER_API_KEY ?? "").trim();
  const baseUrl = (process.env.OPENROUTER_BASE_URL || DEFAULT_OPENROUTER_BASE_URL).trim();
  const model = (process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL).trim();
  const forceDemo = aiModeRaw === "demo";
  return { apiKey, baseUrl, model, forceDemo };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callOpenRouterStructured(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  referer?: string;
}): Promise<{ output: LlmStructuredOutput; metadata: OpenRouterMetadata }> {
  const { apiKey, baseUrl, model, systemPrompt, messages, referer } = params;
  if (!apiKey) {
    throw new OpenRouterError("MISSING_API_KEY", "OpenRouter API key is not configured.", 401);
  }

  const priceCheck = await verifyZeroCostModel(baseUrl, model);
  if (!priceCheck.verifiedZero) {
    throw new OpenRouterError(
      "PAID_MODEL_BLOCKED",
      priceCheck.reason ?? "Non-free models are blocked by the ₹0 budget policy.",
      400,
    );
  }

  const endpoint = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
  const startedAt = Date.now();
  let useResponseFormat = true;
  let lastError: OpenRouterError | null = null;

  // Bounded attempts: at most 1 retry (for transient 429/5xx with backoff, or unsupported response_format).
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0 && lastError && (lastError.code === "RATE_LIMITED" || lastError.code === "UPSTREAM_ERROR")) {
      await sleep(750 * attempt);
    }
    const attemptModel: string =
      attempt === 1 && model === "openrouter/free" && lastError?.code !== "RATE_LIMITED"
        ? "particle-ai/particle-1:free"
        : model;
    const requestBody: Record<string, unknown> = {
      model: attemptModel,
      temperature: 0.35,
      max_tokens: 3000,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
    };
    if (useResponseFormat) {
      requestBody.response_format = { type: "json_object" };
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": referer || "http://localhost:3000",
          "X-Title": "NeuroSpark Developmental Support",
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(22000),
        cache: "no-store",
      });
    } catch (error) {
      const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      lastError = new OpenRouterError(
        isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
        isTimeout
          ? "OpenRouter free model timed out. Please retry."
          : "Could not reach OpenRouter API. Please check network connectivity and retry.",
        isTimeout ? 504 : 502,
      );
      if (attempt === 0) continue;
      throw lastError;
    }

    const requestId = response.headers.get("x-request-id") ?? null;
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      if (response.status === 400 && useResponseFormat && /response_format|json_object|structured/i.test(errText)) {
        useResponseFormat = false;
        lastError = new OpenRouterError("INVALID_RESPONSE", "Model rejected json_object format; retrying.", 400);
        continue;
      }
      if (response.status === 401 || response.status === 403) {
        throw new OpenRouterError(
          "UNAUTHORIZED",
          "OpenRouter rejected the API key (HTTP 401/403). Please verify OPENROUTER_API_KEY.",
          response.status,
          { requestId, modelRequested: model, status: response.status, latencyMs },
        );
      }
      if (response.status === 402) {
        throw new OpenRouterError(
          "PAYMENT_REQUIRED",
          "OpenRouter returned HTTP 402 (quota/credit required). NeuroSpark blocks paid calls and stays at ₹0.",
          402,
          { requestId, modelRequested: model, status: response.status, latencyMs },
        );
      }
      if (response.status === 429) {
        lastError = new OpenRouterError(
          "RATE_LIMITED",
          "OpenRouter free-tier rate limit reached (HTTP 429). Please wait a moment and retry, or switch to Demo Mode.",
          429,
          { requestId, modelRequested: model, status: 429, latencyMs },
        );
        if (attempt === 0) continue;
        throw lastError;
      }
      if (response.status >= 500) {
        lastError = new OpenRouterError(
          "UPSTREAM_ERROR",
          `OpenRouter free upstream returned HTTP ${response.status}. Please retry shortly.`,
          response.status,
          { requestId, modelRequested: model, status: response.status, latencyMs },
        );
        if (attempt === 0) continue;
        throw lastError;
      }
      throw new OpenRouterError(
        "UPSTREAM_ERROR",
        `OpenRouter returned HTTP ${response.status}.`,
        response.status,
        { requestId, modelRequested: model, status: response.status, latencyMs },
      );
    }

    let payload: {
      id?: string;
      model?: string;
      error?: { message?: string; code?: number };
      choices?: Array<{ message?: { content?: string | null } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      lastError = new OpenRouterError("INVALID_RESPONSE", "OpenRouter returned malformed JSON envelope.", 502, {
        requestId,
        modelRequested: attemptModel,
        status: response.status,
        latencyMs,
      });
      if (attempt === 0) continue;
      throw lastError;
    }

    if (payload.error) {
      lastError = new OpenRouterError(
        "UPSTREAM_ERROR",
        payload.error.message || "OpenRouter upstream error.",
        typeof payload.error.code === "number" ? payload.error.code : 502,
        { requestId: payload.id ?? requestId, modelRequested: attemptModel, status: 502, latencyMs },
      );
      if (attempt === 0) continue;
      throw lastError;
    }

    const actualModel = payload.model ?? null;
    if (actualModel && !isFreeModelIdentifier(actualModel) && model !== "openrouter/free") {
      throw new OpenRouterError(
        "PAID_MODEL_BLOCKED",
        `Returned model "${actualModel}" is not a verified :free model.`,
        400,
        { requestId, modelRequested: model, modelUsed: actualModel, status: response.status, latencyMs },
      );
    }

    const rawContent = payload.choices?.[0]?.message?.content;
    if (typeof rawContent !== "string" || !rawContent.trim()) {
      lastError = new OpenRouterError("INVALID_RESPONSE", "OpenRouter returned an empty response.", 502, {
        requestId: payload.id ?? requestId,
        modelRequested: model,
        modelUsed: actualModel,
        status: response.status,
        latencyMs,
      });
      if (attempt === 0) continue;
      throw lastError;
    }

    let parsedJson: unknown;
    try {
      parsedJson = extractStructuredJson(rawContent);
    } catch {
      if (attempt === 0) {
        if (model !== "openrouter/free") {
          useResponseFormat = false;
        }
        lastError = new OpenRouterError("INVALID_RESPONSE", "Model response was not valid JSON.", 502);
        continue;
      }
      throw new OpenRouterError("INVALID_RESPONSE", "Model response was not valid structured JSON.", 502, {
        requestId: payload.id ?? requestId,
        modelRequested: model,
        modelUsed: actualModel,
        status: response.status,
        latencyMs,
      });
    }

    const validated = llmOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      if (attempt === 0) {
        if (model !== "openrouter/free") {
          useResponseFormat = false;
        }
        lastError = new OpenRouterError("INVALID_RESPONSE", "Model JSON failed schema validation.", 502);
        continue;
      }
      throw new OpenRouterError("INVALID_RESPONSE", "Model structured output failed validation.", 502, {
        requestId: payload.id ?? requestId,
        modelRequested: model,
        modelUsed: actualModel,
        status: response.status,
        latencyMs,
      });
    }

    const cleanedObservations: ObservationItem[] = validated.data.observations.map((item) => ({
      category: item.category,
      description: item.description.trim().slice(0, 260),
    }));

    return {
      output: {
        ...validated.data,
        reply: validated.data.reply.trim().slice(0, 1200),
        observations: cleanedObservations,
        followUpQuestion: validated.data.followUpQuestion?.trim()
          ? validated.data.followUpQuestion.trim().slice(0, 280)
          : null,
      },
      metadata: {
        requestId: payload.id ?? requestId,
        modelRequested: model,
        modelUsed: actualModel,
        status: response.status,
        latencyMs,
        usage: payload.usage
          ? {
              promptTokens: payload.usage.prompt_tokens ?? null,
              completionTokens: payload.usage.completion_tokens ?? null,
              totalTokens: payload.usage.total_tokens ?? null,
            }
          : null,
        costGuaranteedZero: true,
      },
    };
  }

  throw lastError ?? new OpenRouterError("UPSTREAM_ERROR", "OpenRouter request failed.", 502);
}
