import type { GenerationRequestInputs, ProductIdentity } from "../../types";
import { generateJson, type GeminiPart } from "../gemini";
import { analysisSchema } from "../schemas";
import { analyzePrompt } from "../prompts";
import { clamp, cleanText } from "../lib/clean";
import { dedupePackageContents, dedupeSpecs } from "../lib/dedupe";
import { parseHints } from "./demo";
import { uniqueBy } from "./validate";
import type { ProgressFn } from "./types";
import { stageReporter } from "./types";

export interface AnalyzeInput {
  request: GenerationRequestInputs;
  image?: { mimeType: string; data: string };
  page?: { title: string; description: string; text: string; price: string | null; url: string } | null;
  signal?: AbortSignal;
  onProgress?: ProgressFn;
}

export interface AnalyzeOutput {
  identity: ProductIdentity;
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  degraded: boolean;
}

const DETECTED_FROM = new Set(["image", "text", "both", "url"]);

function cleanSpecs(value: unknown) {
  if (!Array.isArray(value)) return [];
  const items = value
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const label = cleanText((raw as { label?: unknown }).label, 60);
      const detail = cleanText((raw as { value?: unknown }).value, 220);
      return label && detail ? { label, value: detail } : null;
    })
    .filter((item): item is { label: string; value: string } => Boolean(item));
    return dedupeSpecs(items, 16);
}

function cleanList(value: unknown, max: number, maxLength: number) {
  if (!Array.isArray(value)) return [];
  return uniqueBy(
    value
      .map((item) => cleanText(item, maxLength))
      .filter(Boolean)
      .slice(0, max),
    (item) => item
  );
}

export async function runAnalyze(input: AnalyzeInput): Promise<AnalyzeOutput> {
  const progress = stageReporter(input.onProgress, "analyze");
  const hints = parseHints(input.request, input.page?.title, input.page?.description);
  const started = Date.now();
  progress.start("Reading the product image and supplier details…");

  const parts: GeminiPart[] = [];
  if (input.image) {
    parts.push({
      inlineData: { mimeType: input.image.mimeType, data: input.image.data.replace(/^data:[^;]+;base64,/, "") },
    });
  }

  const prompt = analyzePrompt({
    productContent: input.request.productContent,
    category: input.request.category,
    brand: input.request.brand,
    hasImage: Boolean(input.image),
    pageExcerpt: input.page?.text,
    pageTitle: input.page?.title,
    pagePrice: input.page?.price,
  });
  parts.push({ text: prompt.user });

  try {
    const result = await generateJson<{
      productName?: string;
      brand?: string;
      model?: string;
      category?: string;
      subcategory?: string;
      confidence?: number;
      detectedFrom?: string;
      visualNotes?: string[];
      specs?: Array<{ label?: string; value?: string }>;
      boxItems?: string[];
      uncertainties?: string[];
      searchQueries?: string[];
    }>({
      task: "analyze",
      parts,
      systemInstruction: prompt.system,
      schema: analysisSchema,
      temperature: 0.15,
      maxOutputTokens: 1600,
      timeoutMs: 22_000,
      budgetMs: 38_000,
      signal: input.signal,
    });

    const raw = result.data || {};
    const detectedFromRaw = String(raw.detectedFrom || "").toLowerCase();
    const detectedFrom = DETECTED_FROM.has(detectedFromRaw)
      ? (detectedFromRaw as ProductIdentity["detectedFrom"])
      : input.image && input.request.productContent.trim()
        ? "both"
        : input.image
          ? "image"
          : input.page
            ? "url"
            : "text";

    const searchQueries = cleanList(raw.searchQueries, 6, 140);
    if (searchQueries.length < 3) {
      searchQueries.push(
        `${hints.productName} specifications`,
        `${hints.productName}${hints.model ? ` ${hints.model}` : ""} price in Bangladesh`,
        `${hints.category} দাম বাংলাদেশ`
      );
    }

    const productName = cleanText(raw.productName, 160) || hints.productName;
    const model = cleanText(raw.model, 60) || hints.model || null;
    const parsedSpecs = cleanSpecs(raw.specs);
    const parsedBoxItems = dedupePackageContents(
      cleanList(raw.boxItems, 12, 160),
      productName,
      model,
      input.request.productContent
    );
    const identity: ProductIdentity = {
      productName,
      brand: cleanText(raw.brand, 80) || hints.brand || null,
      model,
      category: cleanText(raw.category, 80) || hints.category,
      subcategory: cleanText(raw.subcategory, 80) || null,
      confidence: clamp(Number(raw.confidence ?? 0.6) || 0.6, 0, 1),
      detectedFrom,
      visualNotes: cleanList(raw.visualNotes, 10, 240),
      specs: parsedSpecs.length ? parsedSpecs : hints.specs,
      boxItems: parsedBoxItems.length ? parsedBoxItems : hints.boxItems,
      uncertainties: cleanList(raw.uncertainties, 6, 200),
      searchQueries: uniqueBy(searchQueries, (query) => query).slice(0, 6),
    };

    const ms = Date.now() - started;
    progress.done(
      `Identified “${identity.productName}” (${Math.round(identity.confidence * 100)}% confidence)`,
      `Model ${result.model} · ${identity.specs.length} specs · ${identity.searchQueries.length} search queries queued`
    );
    return {
      identity,
      model: result.model,
      ms,
      inputTokens: result.usage?.inputTokens || 0,
      outputTokens: result.usage?.outputTokens || 0,
      degraded: false,
    };
  } catch (error) {
    if (input.signal?.aborted) throw error;
    const ms = Date.now() - started;
    progress.warn(
      "Vision analysis was unavailable — continuing with the details you supplied.",
      error instanceof Error ? error.message.slice(0, 240) : undefined
    );
    return {
      identity: {
        productName: hints.productName,
        brand: hints.brand,
        model: hints.model,
        category: hints.category,
        subcategory: null,
        confidence: 0.45,
        detectedFrom: input.image ? "image" : "text",
        visualNotes: input.image ? ["Image supplied but analysis ran in degraded mode."] : [],
        specs: hints.specs,
        boxItems: hints.boxItems,
        uncertainties: ["Product details could not be independently verified."],
        searchQueries: [
          `${hints.productName} specifications`,
          `${hints.productName}${hints.model ? ` ${hints.model}` : ""} price in Bangladesh`,
          `${hints.category} দাম বাংলাদেশ`,
        ],
      },
      model: "offline-heuristics",
      ms,
      inputTokens: 0,
      outputTokens: 0,
      degraded: true,
    };
  }
}
