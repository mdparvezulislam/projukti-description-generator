import type {
  GenerationRequestInputs,
  KeywordIdea,
  ProductIdentity,
  ResearchBrief,
  SourceItem,
  SpecItem,
} from "../../types";
import { generate, extractJson, type GeminiCallResult } from "../gemini";
import { researchSchema, deepReadSchema } from "../schemas";
import { deepReadPrompt, researchPrompt } from "../prompts";
import { asStringArray, cleanText } from "../lib/clean";
import { dedupePackageContents, dedupeSpecs } from "../lib/dedupe";
import { domainOf, truncate } from "../lib/text";
import { extractPage, safeFetchText } from "../lib/safeFetch";
import { isDeepReadEnabled, maxDeepReadPages } from "../config";
import { uniqueBy } from "./validate";
import { stageReporter, type ProgressFn } from "./types";

export interface ResearchInput {
  identity: ProductIdentity;
  request: GenerationRequestInputs;
  deepResearch: boolean;
  signal?: AbortSignal;
  onProgress?: ProgressFn;
}

export interface ResearchOutput {
  research: ResearchBrief;
  model: string;
  deepReadModel: string | null;
  timings: { research: number; deepRead: number };
  tokens: { input: number; output: number };
  warnings: string[];
  degraded: boolean;
}

const INTENTS = new Set(["primary", "secondary", "long-tail", "local", "comparison"]);

function normalizeSources(sources: Array<{ title?: string; url?: string }>): SourceItem[] {
  const items: SourceItem[] = [];
  for (const source of sources) {
    const url = cleanText(source.url, 600);
    if (!/^https?:\/\//i.test(url)) continue;
    const domain = domainOf(url);
    if (!domain) continue;
    items.push({ title: truncate(cleanText(source.title, 160) || domain, 160), url, domain });
  }
  return uniqueBy(items, (source) => source.url).slice(0, 14);
}

function normalizeKeywords(value: unknown, fallback: string[]): KeywordIdea[] {
  const items: KeywordIdea[] = [];
  if (Array.isArray(value)) {
    for (const raw of value) {
      if (!raw || typeof raw !== "object") continue;
      const keyword = cleanText((raw as { keyword?: unknown }).keyword, 120);
      if (!keyword) continue;
      const intentRaw = cleanText((raw as { intent?: unknown }).intent, 30).toLowerCase();
      const intent = (INTENTS.has(intentRaw) ? intentRaw : "secondary") as KeywordIdea["intent"];
      const note = cleanText((raw as { note?: unknown }).note, 160);
      items.push({ keyword, intent, ...(note ? { note } : {}) });
    }
  }
  if (!items.length) {
    fallback.forEach((keyword, index) => {
      items.push({ keyword, intent: index === 0 ? "primary" : index === 1 ? "local" : "secondary" });
    });
  }
  return uniqueBy(items, (item) => item.keyword).slice(0, 18);
}

function normalizeSpecs(value: unknown): SpecItem[] {
  if (!Array.isArray(value)) return [];
  const items: SpecItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const label = cleanText((raw as { label?: unknown }).label, 60);
    const detail = cleanText((raw as { value?: unknown }).value, 220);
    if (label && detail) items.push({ label, value: detail });
  }
  return dedupeSpecs(items, 18);
}

function normalizePrice(value: unknown): string | null {
  const raw = cleanText(value, 80);
  if (!raw) return null;
  if (/^(n\/?a|none|unknown|not (found|available)|no data|-)$/i.test(raw)) return null;
  if (!/\d/.test(raw)) return null;
  return raw;
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

interface DeepReadResult {
  facts: string[];
  specs: SpecItem[];
  boxContents: string[];
  priceNotes: string[];
  buyerQuestions: string[];
  warnings: string[];
  pagesRead: number;
  model: string;
  ms: number;
  tokens: { input: number; output: number };
}

const SKIP_DOMAINS = /(google\.[a-z.]+|googleusercontent\.com|youtube\.com|youtu\.be|facebook\.com|instagram\.com|x\.com|twitter\.com|pinterest\.)/i;

async function deepReadSources(
  identity: ProductIdentity,
  sources: SourceItem[],
  signal: AbortSignal | undefined,
  progress: ReturnType<typeof stageReporter>
): Promise<DeepReadResult | null> {
  const maxPages = await maxDeepReadPages();
  const candidates = sources
    .filter((source) => !SKIP_DOMAINS.test(source.domain || domainOf(source.url)))
    .slice(0, Math.max(0, maxPages + 2));
  if (!candidates.length || maxPages <= 0) return null;

  progress.progress(`Opening ${Math.min(candidates.length, maxPages)} source pages to cross-check specs…`);
  const started = Date.now();
  const fetched = await mapLimit(candidates, 2, async (source) => {
    if (signal?.aborted) return null;
    try {
      const result = await safeFetchText(source.url, { timeoutMs: 4500, maxBytes: 450_000, signal });
      if (result.status >= 400) return null;
      const page = extractPage(result.text, result.finalUrl);
      if (page.text.length < 400) return null;
      return { url: page.url, title: page.title || source.title, text: page.text };
    } catch {
      return null;
    }
  });

  const pages = fetched.filter((page): page is { url: string; title: string; text: string } => Boolean(page));
  if (!pages.length) return null;

  progress.progress(
    `Extracted ${pages.length} page${pages.length === 1 ? "" : "s"} — asking Gemini to pull out verified facts…`
  );

  try {
    const prompt = deepReadPrompt({ identity, pages: pages.slice(0, Math.max(1, maxPages)) });
    const response = await generate({
      task: "research",
      parts: [{ text: prompt.user }],
      systemInstruction: prompt.system,
      schema: deepReadSchema,
      temperature: 0.1,
      maxOutputTokens: 2400,
      timeoutMs: 22_000,
      budgetMs: 32_000,
      signal,
    });
    const data = extractJson<{
      facts?: unknown;
      specs?: unknown;
      boxContents?: unknown;
      priceNotes?: unknown;
      buyerQuestions?: unknown;
      warnings?: unknown;
    }>(response.text);
    return {
      facts: asStringArray(data.facts, 16, 320),
      specs: normalizeSpecs(data.specs),
      boxContents: asStringArray(data.boxContents, 10, 180),
      priceNotes: asStringArray(data.priceNotes, 5, 200),
      buyerQuestions: asStringArray(data.buyerQuestions, 6, 240),
      warnings: asStringArray(data.warnings, 6, 240),
      pagesRead: pages.length,
      model: response.model,
      ms: Date.now() - started,
      tokens: {
        input: response.usage?.inputTokens || 0,
        output: response.usage?.outputTokens || 0,
      },
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    progress.warn(
      "Source pages were read but fact extraction failed — continuing with the search summary.",
      error instanceof Error ? error.message.slice(0, 200) : undefined
    );
    return {
      facts: [],
      specs: [],
      boxContents: [],
      priceNotes: [],
      buyerQuestions: [],
      warnings: [],
      pagesRead: pages.length,
      model: "none",
      ms: Date.now() - started,
      tokens: { input: 0, output: 0 },
    };
  }
}

export async function runResearch(input: ResearchInput): Promise<ResearchOutput> {
  const progress = stageReporter(input.onProgress, "research");
  const warnings: string[] = [];
  const queryList = input.identity.searchQueries.slice(0, 5);
  progress.start("Searching Google for live market data…", `${queryList.length} research queries queued`);

  const prompt = researchPrompt({
    identity: input.identity,
    brand: input.request.brand,
    extraQueries: input.request.keywordsInclude,
  });

  const started = Date.now();
  let call: GeminiCallResult | null = null;
  let parsed: Record<string, unknown> | null = null;

  try {
    call = await generate({
      task: "research",
      parts: [{ text: prompt.user }],
      systemInstruction: prompt.system,
      grounding: true,
      schema: researchSchema,
      temperature: 0.25,
      maxOutputTokens: 3200,
      timeoutMs: 28_000,
      budgetMs: 48_000,
      signal: input.signal,
    });
    try {
      parsed = extractJson<Record<string, unknown>>(call.text);
    } catch {
      progress.progress("Search finished — structuring findings…");
      call = await generate({
        task: "research",
        parts: [
          { text: prompt.user },
          {
            text: `Convert your previous research into valid JSON matching the exact schema keys only:\n${call.text.slice(0, 8000)}`,
          },
        ],
        systemInstruction: prompt.system,
        schema: researchSchema,
        temperature: 0.1,
        maxOutputTokens: 2800,
        timeoutMs: 22_000,
        budgetMs: 34_000,
        signal: input.signal,
      });
      parsed = extractJson<Record<string, unknown>>(call.text);
    }
  } catch (error) {
    if (input.signal?.aborted) throw error;
    warnings.push("Live market research is unavailable right now; copy was written from product details only.");
    progress.warn(
      "Live Google research was unavailable — writing from the product details you supplied.",
      error instanceof Error ? error.message.slice(0, 200) : undefined
    );
    return {
      research: {
        summary: "",
        searchQueries: queryList,
        engine: "Unavailable — product details only",
        sources: [],
        deepReadCount: 0,
        marketInsights: [],
        competitorTitles: [],
        keywords: normalizeKeywords(null, [input.identity.productName, ...queryList.slice(0, 4)]),
        priceHintBDT: null,
        commonSpecs: [],
        verifiedBoxContents: [],
        buyerQuestions: [],
        claimsToAvoid: [],
        verifiedFacts: [],
        groundingUsed: false,
        researchedAt: new Date().toISOString(),
      },
      model: "none",
      deepReadModel: null,
      timings: { research: Date.now() - started, deepRead: 0 },
      tokens: { input: 0, output: 0 },
      warnings,
      degraded: true,
    };
  }

  const sources = normalizeSources(call.sources);
  if (call.groundingUsed && !sources.length) {
    warnings.push("Google grounding returned no citations for these queries.");
  }

  const research: ResearchBrief = {
    summary: cleanText(parsed?.summary, 1600),
    searchQueries: uniqueBy(
      [...(call.webQueries || []).map((query) => cleanText(query, 140)), ...queryList].filter(Boolean),
      (query) => query
    ).slice(0, 6),
    engine: call.groundingUsed
      ? "Google Search (Gemini grounding)"
      : "Gemini model knowledge (search unavailable)",
    sources,
    deepReadCount: 0,
    marketInsights: asStringArray(parsed?.marketInsights, 8, 400),
    competitorTitles: asStringArray(parsed?.competitorTitles, 8, 180),
    keywords: normalizeKeywords(parsed?.keywords, [input.identity.productName, ...queryList.slice(0, 4)]),
    priceHintBDT: normalizePrice(parsed?.priceHintBDT),
    commonSpecs: normalizeSpecs(parsed?.commonSpecs),
    verifiedBoxContents: dedupePackageContents(
      asStringArray(parsed?.verifiedBoxContents, 10, 180),
      input.identity.productName,
      input.identity.model,
      input.request.productContent
    ),
    buyerQuestions: asStringArray(parsed?.buyerQuestions, 8, 240),
    claimsToAvoid: asStringArray(parsed?.claimsToAvoid, 8, 240),
    verifiedFacts: asStringArray(parsed?.verifiedFacts, 16, 320),
    groundingUsed: call.groundingUsed,
    researchedAt: new Date().toISOString(),
  };

  progress.done(
    call.groundingUsed
      ? `Research complete — ${sources.length} Google sources, ${research.keywords.length} keywords`
      : "Research complete from model knowledge",
    `Model ${call.model} · ${research.marketInsights.length} insights · ${research.buyerQuestions.length} buyer questions`
  );

  let deepReadModel: string | null = null;
  let deepReadMs = 0;
  let deepReadTokens = { input: 0, output: 0 };

  const alreadyRich = research.commonSpecs.length >= 6 && research.verifiedFacts.length >= 5;
  if (input.deepResearch && (await isDeepReadEnabled()) && sources.length > 0 && !alreadyRich) {
    const deepReporter = stageReporter(input.onProgress, "deepread");
    deepReporter.start("Deep-reading top source pages for additional specs…");
    const deep = await deepReadSources(input.identity, sources, input.signal, deepReporter);
    if (deep) {
      deepReadModel = deep.model;
      deepReadMs = deep.ms;
      deepReadTokens = deep.tokens;
      research.deepReadCount = deep.pagesRead;
      research.commonSpecs = dedupeSpecs([...research.commonSpecs, ...deep.specs], 18);
      research.verifiedBoxContents = dedupePackageContents(
        [...(research.verifiedBoxContents || []), ...deep.boxContents],
        input.identity.productName,
        input.identity.model,
        input.request.productContent
      );
      research.verifiedFacts = uniqueBy([...research.verifiedFacts, ...deep.facts], (fact) => fact).slice(0, 20);
      research.buyerQuestions = uniqueBy([...research.buyerQuestions, ...deep.buyerQuestions], (question) => question).slice(0, 10);
      research.claimsToAvoid = uniqueBy([...research.claimsToAvoid, ...deep.warnings], (claim) => claim).slice(0, 10);
      if (deep.priceNotes.length) {
        research.marketInsights = uniqueBy(
          [...research.marketInsights, ...deep.priceNotes.map((note) => `Price signal: ${note}`)],
          (insight) => insight
        ).slice(0, 10);
      }
      if (!research.summary && deep.facts.length) {
        research.summary = deep.facts.slice(0, 3).join(" ");
      }
      deepReporter.done(
        `Verified ${research.verifiedFacts.length} facts from ${deep.pagesRead} page${deep.pagesRead === 1 ? "" : "s"}`,
        deep.model !== "none" ? `Model ${deep.model} · ${deep.ms}ms` : undefined
      );
    } else {
      deepReporter.warn("No readable source pages to deep-read for this product.");
    }
  }

  return {
    research,
    model: call.model,
    deepReadModel,
    timings: { research: Date.now() - started - deepReadMs, deepRead: deepReadMs },
    tokens: {
      input: (call.usage?.inputTokens || 0) + deepReadTokens.input,
      output: (call.usage?.outputTokens || 0) + deepReadTokens.output,
    },
    warnings,
    degraded: false,
  };
}
