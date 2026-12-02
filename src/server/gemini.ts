import { GoogleGenAI, Type } from "@google/genai";
import type { TaskKind } from "../types";
import { getApiKey, modelOverride } from "./config";
import { TtlCache } from "./lib/cache";
import { AppError, classifyUpstreamError, errorMessage, isAbortError } from "./lib/errors";
import { createLogger } from "./lib/logger";
import { domainOf, extractJson } from "./lib/text";

export { Type };
export { extractJson };

const log = createLogger("gemini");

export interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

export interface GroundingSource {
  title: string;
  url: string;
  domain?: string;
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface GeminiCallRequest {
  task: TaskKind;
  parts: GeminiPart[];
  systemInstruction?: string;
  schema?: unknown;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  budgetMs?: number;
  grounding?: boolean;
  signal?: AbortSignal;
}

export interface GeminiCallResult {
  text: string;
  model: string;
  ms: number;
  sources: GroundingSource[];
  groundingUsed: boolean;
  webQueries: string[];
  usage: TokenUsage | null;
}

interface ClientLike {
  models: {
    generateContent(params: Record<string, unknown>): Promise<unknown>;
    list(params?: Record<string, unknown>): Promise<AsyncIterable<unknown>>;
  };
}

const PREFERENCES: Record<TaskKind, string[]> = {
  analyze: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.7-flash",
    "gemini-4-hydrogen",
  ],
  research: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.7-flash",
    "gemini-4-hydrogen",
  ],
  write: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.5-flash",
    "gemini-4-hydrogen",
  ],
  qc: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.5-flash",
  ],
  refine: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.5-flash",
    "gemini-4-hydrogen",
  ],
};

const FALLBACK_MODEL = "gemini-3.5-flash-lite";
const EXCLUDE_RE =
  /(^gemini-(?:1\.5|2\.0|2\.5)-|embedding|aqa|tts|image|veo|lyria|robotics|omni|nano-banana|gemma|imagen|antigravity|deep-research|genie|transcribe|computer-use|customtools)/i;
const catalogCache = new TtlCache<{ models: string[] | null }>(4, 10 * 60 * 1000);
let groundingCooldownUntil = 0;
const modelCooldownUntil = new Map<string, number>();

let testClient: ClientLike | null = null;
let cachedClient: { key: string; client: ClientLike } | null = null;

function createGenAiClient(apiKey: string): ClientLike {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "projukti-description-generator/4.0" },
      retryOptions: { attempts: 1 },
    },
  }) as unknown as ClientLike;
}

export function __setGeminiClientForTests(client: ClientLike | null): void {
  testClient = client;
  groundingCooldownUntil = 0;
  modelCooldownUntil.clear();
  catalogCache.clear();
}

export function __resetGemini(): void {
  testClient = null;
  cachedClient = null;
  groundingCooldownUntil = 0;
  modelCooldownUntil.clear();
  catalogCache.clear();
}

async function getClient(): Promise<ClientLike> {
  if (testClient) return testClient;
  const key = await getApiKey();
  if (!key) {
    throw new AppError(
      "NO_API_KEY",
      "No Gemini API key is configured. Add one in Settings or Cloudflare Worker secrets to enable live generation."
    );
  }
  if (!cachedClient || cachedClient.key !== key) {
    cachedClient = {
      key,
      client: createGenAiClient(key),
    };
    groundingCooldownUntil = 0;
    catalogCache.clear();
  }
  return cachedClient.client;
}

export async function listAvailableModels(force = false): Promise<string[] | null> {
  if (!force) {
    const cached = catalogCache.get("catalog");
    if (cached) return cached.models;
  }
  let client: ClientLike;
  try {
    client = await getClient();
  } catch {
    return null;
  }
  try {
    const pager = await client.models.list({ config: { pageSize: 200 } });
    const names: string[] = [];
    for await (const raw of pager) {
      const model = raw as { name?: string; supportedActions?: string[] };
      const name = (model?.name || "").replace(/^models\//, "");
      if (!name) continue;
      if (EXCLUDE_RE.test(name)) continue;
      if (model.supportedActions?.length && !model.supportedActions.includes("generateContent")) {
        continue;
      }
      names.push(name);
    }
    const unique = Array.from(new Set(names));
    catalogCache.set("catalog", { models: unique.length ? unique : null });
    return unique.length ? unique : null;
  } catch (error) {
    log.warn("Model catalog unavailable", errorMessage(error).slice(0, 200));
    catalogCache.set("catalog", { models: null });
    return null;
  }
}

export async function resolveModel(
  task: TaskKind,
  available: string[] | null
): Promise<{ model: string; source: "auto" | "env" }> {
  const override = await modelOverride(task);
  if (override) return { model: override, source: "env" };
  const preferences = PREFERENCES[task];
  if (available && available.length) {
    for (const candidate of preferences) {
      if (available.includes(candidate)) return { model: candidate, source: "auto" };
    }
    const flash = available.find((name) => /flash/i.test(name));
    return { model: flash || available[0], source: "auto" };
  }
  return { model: preferences[0] || FALLBACK_MODEL, source: "auto" };
}

async function buildChain(task: TaskKind, available: string[] | null): Promise<string[]> {
  const override = await modelOverride(task);
  const now = Date.now();
  const cooled: string[] = [];
  const chain: string[] = [];
  const pushCandidate = (name: string) => {
    if (chain.includes(name) || cooled.includes(name)) return;
    if ((modelCooldownUntil.get(name) || 0) > now) {
      cooled.push(name);
    } else {
      chain.push(name);
    }
  };

  if (override) pushCandidate(override);
  for (const candidate of PREFERENCES[task]) {
    if (available && available.length && !available.includes(candidate)) continue;
    pushCandidate(candidate);
  }
  if (available && available.length) {
    for (const name of available) {
      if (chain.length >= 6) break;
      if (/flash/i.test(name)) pushCandidate(name);
    }
  }
  for (const fallback of cooled) {
    if (chain.length >= 6) break;
    chain.push(fallback);
  }
  if (!chain.length) chain.push(FALLBACK_MODEL);
  return chain.slice(0, 6);
}

interface RawResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
    groundingMetadata?: {
      webSearchQueries?: string[];
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    };
  }>;
  text?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  promptFeedback?: { blockReason?: string };
}

export function extractResponseText(response: RawResponse): string {
  const parts = response.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const text = parts
      .filter((part) => typeof part?.text === "string" && !part.thought)
      .map((part) => part.text || "")
      .join("");
    if (text.trim()) return text;
  }
  if (typeof response.text === "string") return response.text;
  return "";
}

function extractSources(response: RawResponse): { sources: GroundingSource[]; queries: string[] } {
  const metadata = response.candidates?.[0]?.groundingMetadata;
  const sources: GroundingSource[] = [];
  const seen = new Set<string>();
  for (const chunk of metadata?.groundingChunks || []) {
    const uri = chunk?.web?.uri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      title: chunk.web?.title || domainOf(uri) || uri,
      url: uri,
      domain: domainOf(uri),
    });
  }
  return { sources, queries: metadata?.webSearchQueries || [] };
}

function extractUsage(response: RawResponse): TokenUsage | null {
  const usage = response.usageMetadata;
  if (!usage) return null;
  return {
    inputTokens: usage.promptTokenCount,
    outputTokens: usage.candidatesTokenCount,
    totalTokens: usage.totalTokenCount,
  };
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new AppError("ABORTED", "Cancelled"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

async function callOnce(
  client: ClientLike,
  model: string,
  request: GeminiCallRequest,
  grounding: boolean
): Promise<{ response: RawResponse; ms: number }> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = request.timeoutMs ?? 20_000;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  request.signal?.addEventListener("abort", onAbort, { once: true });

  const config: Record<string, unknown> = {
    temperature: request.temperature ?? 0.7,
    maxOutputTokens: request.maxOutputTokens ?? 8192,
    abortSignal: controller.signal,
  };
  if (request.systemInstruction) config.systemInstruction = request.systemInstruction;
  if (grounding) {
    config.tools = [{ googleSearch: {} }];
  } else if (request.schema) {
    config.responseMimeType = "application/json";
    config.responseSchema = request.schema;
  }

  const started = Date.now();
  try {
    const raw = (await client.models.generateContent({
      model,
      contents: [{ role: "user", parts: request.parts }],
      config,
    })) as RawResponse;
    return { response: raw, ms: Date.now() - started };
  } catch (error) {
    if (timedOut) {
      throw new AppError("TIMEOUT", `${model} timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    request.signal?.removeEventListener("abort", onAbort);
  }
}

export async function generate(request: GeminiCallRequest): Promise<GeminiCallResult> {
  const client = await getClient();
  if (request.signal?.aborted) throw new AppError("ABORTED", "Cancelled");

  const available = await listAvailableModels().catch(() => null);
  const chain = await buildChain(request.task, available);
  const canTryGrounding = Boolean(request.grounding) && Date.now() >= groundingCooldownUntil;
  const modes: boolean[] = canTryGrounding ? [true, false] : [false];
  let lastError: unknown = null;
  let firstFailure: string | null = null;
  const startedTotal = Date.now();

  for (const grounding of modes) {
    let groundingQuotaFailures = 0;
    for (const model of chain) {
      if (grounding && groundingQuotaFailures >= 2) break;
      for (let attempt = 0; attempt < (grounding ? 1 : 2); attempt += 1) {
        if (request.signal?.aborted) throw new AppError("ABORTED", "Cancelled");
        if (request.budgetMs && Date.now() - startedTotal > request.budgetMs) {
          throw new AppError(
            "TIMEOUT",
            `Gemini did not answer within the ${Math.round((request.budgetMs || 0) / 1000)}s budget.`,
            firstFailure ? firstFailure.slice(0, 300) : undefined
          );
        }
        try {
          const { response, ms } = await callOnce(client, model, request, grounding);
          const text = extractResponseText(response);
          if (!text.trim()) {
            throw new AppError(
              "UPSTREAM_INVALID",
              `Empty response from ${model}${response.promptFeedback?.blockReason ? ` (${response.promptFeedback.blockReason})` : ""}`
            );
          }
          modelCooldownUntil.delete(model);
          const { sources, queries } = extractSources(response);
          log.info(
            `${request.task} · ${model}${grounding ? "+search" : ""} · ${ms}ms · ${text.length} chars · ${sources.length} sources`
          );
          return {
            text,
            model,
            ms,
            sources,
            groundingUsed: grounding,
            webQueries: queries,
            usage: extractUsage(response),
          };
        } catch (error) {
          if (isAbortError(error) || request.signal?.aborted) {
            throw new AppError("ABORTED", "Generation cancelled.");
          }
          const classified = classifyUpstreamError(error);
          const errText = errorMessage(error);
          firstFailure = firstFailure || classified.message;
          lastError = error;
          log.warn(
            `${request.task} · ${model}${grounding ? "+search" : ""} attempt ${attempt + 1} failed: ${classified.message.slice(0, 240)}`
          );
          if (/quota|429|RESOURCE_EXHAUSTED/i.test(errText)) {
            if (grounding) {
              groundingQuotaFailures += 1;
              if (groundingQuotaFailures >= 2) {
                groundingCooldownUntil = Date.now() + 3 * 60 * 1000;
              }
            } else {
              modelCooldownUntil.set(model, Date.now() + 3 * 60 * 1000);
            }
            break;
          }
          if (/503|UNAVAILABLE|timed out/i.test(errText)) {
            modelCooldownUntil.set(model, Date.now() + 15_000);
            if (!grounding && attempt === 0 && model === chain[chain.length - 1]) {
              await abortableDelay(1200, request.signal);
              continue;
            }
            break;
          }
          if (!classified.retryable) break;
          if (attempt === 0 && !grounding) {
            await abortableDelay(classified.retryAfterMs, request.signal);
          }
        }
      }
    }
    if (request.grounding && grounding) {
      log.warn(`${request.task}: Google Search grounding failed, continuing without search.`);
    }
  }

  throw new AppError(
    "UPSTREAM_UNAVAILABLE",
    "Every Gemini model is busy or unavailable right now. Please try again in a moment.",
    firstFailure ? firstFailure.slice(0, 400) : errorMessage(lastError).slice(0, 400)
  );
}

export async function generateJson<T>(request: GeminiCallRequest): Promise<GeminiCallResult & { data: T }> {
  const first = await generate({ ...request, grounding: false });
  try {
    return { ...first, data: extractJson<T>(first.text) };
  } catch (error) {
    log.warn(`${request.task}: JSON parse failed, requesting a repair.`, errorMessage(error));
    const repairParts: GeminiPart[] = [
      ...request.parts,
      {
        text: `The previous response was not valid JSON. Return the SAME content again as one valid JSON object only, with no markdown fences and no commentary. Broken output:\n${first.text.slice(0, 12000)}`,
      },
    ];
    const repaired = await generate({
      ...request,
      parts: repairParts,
      schema: request.schema,
      temperature: 0.1,
      grounding: false,
    });
    try {
      return { ...repaired, data: extractJson<T>(repaired.text) };
    } catch (repairError) {
      throw new AppError(
        "UPSTREAM_INVALID",
        "Gemini returned a response that could not be read as structured data. Please try again.",
        errorMessage(repairError).slice(0, 300)
      );
    }
  }
}

async function probeClientModels(client: ClientLike): Promise<{ model: string; latencyMs: number }> {
  let candidates = PREFERENCES.analyze;
  try {
    const pager = await client.models.list({ config: { pageSize: 200 } });
    const discovered: string[] = [];
    for await (const raw of pager) {
      const m = raw as { name?: string; supportedActions?: string[] };
      const name = (m?.name || "").replace(/^models\//, "");
      if (!name || EXCLUDE_RE.test(name)) continue;
      if (m.supportedActions?.length && !m.supportedActions.includes("generateContent")) continue;
      discovered.push(name);
    }
    if (discovered.length) {
      const matched = PREFERENCES.analyze.filter((c) => discovered.includes(c));
      candidates = matched.length ? matched : discovered.slice(0, 3);
    }
  } catch {
    /* fall through to PREFERENCES.analyze */
  }

  let lastError: unknown = null;
  for (const model of candidates.slice(0, 3)) {
    const started = Date.now();
    try {
      const response = (await client.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: "Reply with exactly: OK" }] }],
        config: { temperature: 0, maxOutputTokens: 32, abortSignal: AbortSignal.timeout(15_000) },
      })) as RawResponse;
      const text = extractResponseText(response).trim();
      if (!text) throw new AppError("UPSTREAM_INVALID", "Gemini replied with an empty response.");
      return { model, latencyMs: Date.now() - started };
    } catch (error) {
      lastError = error;
      if (/api key not valid|API_KEY_INVALID|invalid api key|UNAUTHENTICATED/i.test(errorMessage(error))) {
        throw error;
      }
    }
  }
  throw lastError || new AppError("UPSTREAM_UNAVAILABLE", "Could not verify key against Gemini models.");
}

export async function verifyCandidateApiKey(apiKey: string): Promise<{ model: string; latencyMs: number }> {
  const client = testClient || createGenAiClient(apiKey);
  return probeClientModels(client);
}

export async function testConnection(): Promise<{ model: string; latencyMs: number }> {
  const client = await getClient();
  return probeClientModels(client);
}

export function catalogSize(): number {
  return catalogCache.get("catalog")?.models?.length ?? 0;
}

export function invalidateCatalog(): void {
  groundingCooldownUntil = 0;
  modelCooldownUntil.clear();
  catalogCache.clear();
}
