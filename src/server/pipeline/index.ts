import crypto from "node:crypto";
import type {
  Deliverables,
  DescriptionLayout,
  GenerationMode,
  GenerationRequest,
  GenerationResult,
  LanguageMix,
  LengthMode,
  ProductIdentity,
  QualityReport,
  ResearchBrief,
  Tone,
} from "../../types";
import { getLayoutMeta, isDescriptionLayout } from "../../lib/layouts";
import { readRuntimeVar } from "../../db/env";
import { clearAllCachedResults, getCachedResult, setCachedResult } from "../../db/repository";
import { DEFAULTS, isDemoMode, isQcEnabled, modelOverride } from "../config";
import { InFlight } from "../lib/cache";
import { AppError, isAbortError } from "../lib/errors";
import { createLogger } from "../lib/logger";
import { hashPayload, nowIso } from "../lib/text";
import { fetchImageAsData, fetchProductPage, type ExtractedPage } from "../lib/safeFetch";
import { runAnalyze } from "./analyze";
import { runResearch } from "./research";
import { runWrite } from "./write";
import { runQc } from "./qc";
import { buildDemoBundle } from "./demo";
import { mergeModelQuality, runDeterministicQuality } from "./validate";
import { noopProgress, stageReporter, type ProgressFn } from "./types";

const log = createLogger("pipeline");
const inFlight = new InFlight<GenerationResult>();

export interface RunGenerationOptions {
  request: GenerationRequest;
  image?: { mimeType: string; data: string };
  signal?: AbortSignal;
  onProgress?: ProgressFn;
  refresh?: boolean;
}

const TONES = new Set<Tone>(["persuasive", "professional", "friendly", "luxury", "urgency"]);
const LENGTHS = new Set<LengthMode>(["concise", "standard", "detailed"]);
const MIXES = new Set<LanguageMix>(["60-40", "70-30", "50-50", "bangla", "english"]);

function asString(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function buildRequestInputs(raw: GenerationRequest) {
  const brand = asString(raw.brand, 80) || DEFAULTS.brand;
  const tone = TONES.has(raw.tone as Tone) ? (raw.tone as Tone) : DEFAULTS.tone;
  const length = LENGTHS.has(raw.length as LengthMode) ? (raw.length as LengthMode) : DEFAULTS.length;
  const languageMix = MIXES.has(raw.languageMix as LanguageMix)
    ? (raw.languageMix as LanguageMix)
    : DEFAULTS.languageMix;
  const layoutStyle: DescriptionLayout = isDescriptionLayout(raw.layoutStyle)
    ? raw.layoutStyle
    : DEFAULTS.layoutStyle;

  const productUrl = asString(raw.productUrl, 2000);
  if (productUrl && !/^https?:\/\//i.test(productUrl)) {
    throw new AppError("BAD_REQUEST", "Product link must start with http:// or https://");
  }

  return {
    productContent: asString(raw.productContent, 8000),
    productUrl: productUrl || undefined,
    category: asString(raw.category, 120) || undefined,
    brand,
    tone,
    length,
    languageMix,
    layoutStyle,
    keywordsInclude: asString(raw.keywordsInclude, 400) || undefined,
    notes: asString(raw.notes, 1500) || undefined,
    deepResearch: raw.deepResearch !== false,
  };
}

function newId(): string {
  return `gen_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

async function cacheKey(inputs: ReturnType<typeof buildRequestInputs>, image?: { data: string }): Promise<string> {
  const imageHash = image
    ? crypto.createHash("sha256").update(image.data).digest("hex").slice(0, 24)
    : "no-image";
  const [demo, mAnalyze, mResearch, mWrite, mQc] = await Promise.all([
    isDemoMode(),
    modelOverride("analyze"),
    modelOverride("research"),
    modelOverride("write"),
    modelOverride("qc"),
  ]);
  return hashPayload({
    v: 5,
    inputs,
    imageHash,
    demo,
    models: [mAnalyze || "", mResearch || "", mWrite || "", mQc || ""].join("|"),
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(new AppError("ABORTED", "Cancelled"));
        },
        { once: true }
      );
    }
  });
}

function allowAbsoluteClaims(notes?: string): boolean {
  return /original|authentic|genuine|ওয়ারেন্টি|warranty|গ্যারান্টি|guarantee/i.test(notes || "");
}

function sumUsage(
  total: { input: number; output: number },
  part: { input?: number; output?: number } | null | undefined
) {
  total.input += part?.input || 0;
  total.output += part?.output || 0;
}

const DEMO_STAGES: Array<{ stage: "intake" | "analyze" | "research" | "write" | "review" | "validate"; message: string; detail: string }> = [
  { stage: "intake", message: "Reading product inputs", detail: "Brand, category, tone and language mix locked in" },
  { stage: "analyze", message: "Analysing the product", detail: "Extracting identity and specifications" },
  { stage: "research", message: "Researching the market", detail: "Keyword and competitor scan" },
  { stage: "write", message: "Writing the bilingual listing", detail: "Bangla narrative + English specifications" },
  { stage: "review", message: "Checking quality", detail: "Language ratio, structure and compliance" },
  { stage: "validate", message: "Finalising deliverables", detail: "SEO pack, FAQs and social captions" },
];

async function runOffline(input: {
  request: ReturnType<typeof buildRequestInputs>;
  image?: { mimeType: string; data: string };
  mode: GenerationMode;
  page: ExtractedPage | null;
  notice: string;
  timings: Record<string, number>;
  onProgress?: ProgressFn;
  signal?: AbortSignal;
}): Promise<GenerationResult> {
  const progress = input.onProgress || noopProgress;
  const totalStart = Date.now();
  const delayRaw = await readRuntimeVar("DEMO_STAGE_DELAY_MS");
  const delay = Math.max(0, Number(delayRaw ?? "220"));

  for (const stage of DEMO_STAGES) {
    const reporter = stageReporter(progress, stage.stage);
    reporter.start(stage.message, stage.detail);
    await sleep(delay, input.signal);
    input.timings[stage.stage] = delay;
    if (stage.stage !== "intake" && stage.stage !== "validate") {
      reporter.done(stage.detail);
    }
  }

  const bundle = buildDemoBundle({
    request: input.request,
    mode: input.mode,
    hasImage: Boolean(input.image),
    page: input.page ? { title: input.page.title, description: input.page.description, price: input.page.price } : null,
    pageUrl: input.request.productUrl || null,
  });

  const validateReporter = stageReporter(progress, "validate");
  validateReporter.done(
    `Quality score ${bundle.quality.score}/100`,
    `${bundle.quality.checks.filter((check) => check.status === "pass").length}/${bundle.quality.checks.length} checks passed`
  );

  const totalMs = Date.now() - totalStart;
  const result: GenerationResult = {
    id: newId(),
    input: input.request,
    identity: bundle.identity,
    research: bundle.research,
    deliverables: bundle.deliverables,
    quality: bundle.quality,
    meta: {
      mode: input.mode,
      models: { analyze: "offline-template", research: "offline-template", write: "offline-template" },
      timings: { ...input.timings, total: totalMs },
      totalMs,
      cached: false,
      notice: input.notice,
      generatedAt: nowIso(),
      usage: null,
    },
  };
  stageReporter(progress, "done").done(
    input.mode === "demo" ? "Demo listing ready" : "Fallback listing ready",
    `${result.deliverables.plainText.split(/\s+/).filter(Boolean).length} words`
  );
  return result;
}

export async function runGeneration(options: RunGenerationOptions): Promise<GenerationResult> {
  const inputs = buildRequestInputs(options.request);
  let image = options.image;
  const hasAnyInput = Boolean(inputs.productContent || image || inputs.productUrl);
  if (!hasAnyInput) {
    throw new AppError(
      "BAD_REQUEST",
      "Add a product photo, a product link, or a few product details before generating."
    );
  }

  const key = await cacheKey(inputs, image);
  if (!options.refresh) {
    const cached = await getCachedResult(key);
    if (cached) {
      cached.meta = { ...cached.meta, cached: true, totalMs: 0 };
      const progress = options.onProgress || noopProgress;
      stageReporter(progress, "intake").done("Loaded a recent generation from cache", "Identical inputs — no API call needed");
      stageReporter(progress, "done").done("Listing ready", "Served from the 6-hour result cache");
      log.info(`Cache hit for ${inputs.productContent.slice(0, 40) || "image-only"} request`);
      return cached;
    }
  }

  return inFlight.run(key, async () => {
    const progress = options.onProgress || noopProgress;
    const totalStart = Date.now();
    const timings: Record<string, number> = {};
    const models: GenerationResult["meta"]["models"] = {};
    const warnings: string[] = [];
    const usage = { input: 0, output: 0 };

    if (await isDemoMode()) {
      let page: ExtractedPage | null = null;
      if (inputs.productUrl) {
        const reporter = stageReporter(progress, "intake");
        reporter.progress("Reading the product link…");
        try {
          const pageStarted = Date.now();
          page = await fetchProductPage(inputs.productUrl, { timeoutMs: 12_000, signal: options.signal });
          timings.pageFetch = Date.now() - pageStarted;
          if (!image && page.images[0]) {
            image = await fetchImageAsData(page.images[0], { signal: options.signal }).catch(() => undefined);
          }
        } catch (error) {
          warnings.push("The product link could not be read; demo content used the text you supplied.");
          reporter.warn(
            "Could not read that product link — continuing with your text.",
            error instanceof Error ? error.message.slice(0, 160) : undefined
          );
        }
      }
      const result = await runOffline({
        request: inputs,
        image,
        mode: "demo",
        page,
        notice:
          "Demo mode: no Gemini API key is configured, so this listing comes from the offline bilingual template. Add a key in Settings for live vision, Google Search research and AI copywriting.",
        timings,
        onProgress: options.onProgress,
        signal: options.signal,
      });
      if (warnings.length) result.meta.notice = `${warnings.join(" ")} ${result.meta.notice || ""}`.trim();
      return result;
    }

    const intake = stageReporter(progress, "intake");
    intake.start(
      "Reading product inputs",
      `${inputs.brand} · ${getLayoutMeta(inputs.layoutStyle).shortLabel} · ${inputs.tone} tone · ${inputs.languageMix} mix${image ? " · image attached" : ""}`
    );

    let page: ExtractedPage | null = null;
    if (inputs.productUrl) {
      intake.progress("Opening the product link…", inputs.productUrl);
      const pageStart = Date.now();
      try {
        page = await fetchProductPage(inputs.productUrl, { timeoutMs: 13_000, signal: options.signal });
        timings.pageFetch = Date.now() - pageStart;
        intake.progress(
          `Imported page data — ${page.title || page.url}`,
          `${page.price ? `Price hint ${page.price} · ` : ""}${page.images.length} images found`
        );
        if (!image && page.images[0]) {
          const fetchedImage = await fetchImageAsData(page.images[0], { signal: options.signal }).catch(() => undefined);
          if (fetchedImage) {
            image = fetchedImage;
            intake.progress("Downloaded the main product image for vision analysis.");
          }
        }
      } catch (error) {
        if (isAbortError(error) || options.signal?.aborted) throw error;
        warnings.push("The product link could not be read; generation continued with the text details.");
        intake.warn(
          "Could not read that product link — continuing with your text.",
          error instanceof Error ? error.message.slice(0, 180) : undefined
        );
      }
    }
    intake.done("Inputs received", page ? "Product page imported" : "Product details accepted");

    const analysis = await runAnalyze({
      request: inputs,
      image,
      page,
      signal: options.signal,
      onProgress: options.onProgress,
    });
    timings.analyze = analysis.ms;
    models.analyze = analysis.model;
    sumUsage(usage, { input: analysis.inputTokens, output: analysis.outputTokens });
    if (analysis.degraded) warnings.push("Vision analysis ran in a reduced mode.");
    let identity: ProductIdentity = analysis.identity;

    const researchResult = await runResearch({
      identity,
      request: inputs,
      deepResearch: inputs.deepResearch,
      signal: options.signal,
      onProgress: options.onProgress,
    });
    timings.research = researchResult.timings.research;
    if (researchResult.timings.deepRead) timings.deepread = researchResult.timings.deepRead;
    models.research = researchResult.model;
    if (researchResult.deepReadModel) models.research = `${researchResult.model} + ${researchResult.deepReadModel}`;
    sumUsage(usage, { input: researchResult.tokens.input, output: researchResult.tokens.output });
    warnings.push(...researchResult.warnings);
    let research: ResearchBrief = researchResult.research;

    let deliverables: Deliverables | null = null;
    let fromModel = false;
    try {
      const writeResult = await runWrite({
        identity,
        research,
        request: inputs,
        signal: options.signal,
        onProgress: options.onProgress,
      });
      deliverables = writeResult.deliverables;
      fromModel = true;
      timings.write = writeResult.ms;
      models.write = writeResult.model;
      sumUsage(usage, { input: writeResult.inputTokens, output: writeResult.outputTokens });
    } catch (error) {
      if (isAbortError(error) || options.signal?.aborted) throw error;
      warnings.push("The copywriting model failed; a deterministic bilingual fallback listing was assembled instead.");
      log.warn("Write stage failed, falling back to template copy", error instanceof Error ? error.message : String(error));
    }

    let outputMode: GenerationMode = "live";
    if (!deliverables) {
      const bundle = buildDemoBundle({
        request: inputs,
        mode: "fallback",
        hasImage: Boolean(image),
        page: page ? { title: page.title, description: page.description, price: page.price } : null,
        pageUrl: inputs.productUrl || null,
      });
      deliverables = bundle.deliverables;
      if (!identity.specs.length) identity = bundle.identity;
      if (!research.keywords.length) research = bundle.research;
      outputMode = "fallback";
    }

    const validateStart = Date.now();
    let quality: QualityReport = runDeterministicQuality({
      deliverables,
      identity,
      research,
      request: inputs,
      allowAbsoluteClaims: allowAbsoluteClaims(inputs.notes),
    });
    timings.validate = Date.now() - validateStart;
    timings.total = Date.now() - totalStart;

    if ((await isQcEnabled()) && fromModel) {
      const reviewStart = Date.now();
      const qc = await runQc({
        deliverables,
        identity,
        research,
        request: inputs,
        signal: options.signal,
        onProgress: options.onProgress,
      });
      if (qc) {
        quality = mergeModelQuality(quality, qc.review);
        timings.review = Date.now() - reviewStart;
        models.qc = qc.model;
        sumUsage(usage, { input: qc.inputTokens, output: qc.outputTokens });
      }
    }

    const totalMs = Date.now() - totalStart;
    const uniqueWarnings = Array.from(new Set(warnings));
    const result: GenerationResult = {
      id: newId(),
      input: inputs,
      identity,
      research,
      deliverables,
      quality,
      meta: {
        mode: outputMode,
        models,
        timings,
        totalMs,
        cached: false,
        notice: uniqueWarnings.length ? uniqueWarnings.join(" ") : undefined,
        generatedAt: nowIso(),
        usage: { inputTokens: usage.input, outputTokens: usage.output, totalTokens: usage.input + usage.output },
      },
    };

    if (outputMode === "live" && !uniqueWarnings.length) {
      await setCachedResult(key, result);
    }

    stageReporter(progress, "done").done(
      "Listing ready",
      `${result.deliverables.plainText.split(/\s+/).filter(Boolean).length} words · quality ${quality.score}/100 · ${totalMs}ms`
    );
    log.info(
      `Generated ${result.id} in ${totalMs}ms (mode=${outputMode}, score=${quality.score}, models=${Object.values(models).join(", ")})`
    );
    return result;
  });
}

export async function clearGenerationCache(): Promise<number> {
  return clearAllCachedResults();
}
