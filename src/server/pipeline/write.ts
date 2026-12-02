import type {
  Deliverables,
  GenerationRequestInputs,
  LanguageMix,
  ProductIdentity,
  ResearchBrief,
} from "../../types";
import { getLayoutMeta } from "../../lib/layouts";
import { generateJson } from "../gemini";
import { languageRatio } from "../lib/text";
import { deliverablesSchema } from "../schemas";
import { languageRepairPrompt, writePrompt } from "../prompts";
import { normalizeDeliverables } from "./validate";
import { stageReporter, type ProgressFn } from "./types";

export interface WriteInput {
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
  signal?: AbortSignal;
  onProgress?: ProgressFn;
}

export interface WriteOutput {
  deliverables: Deliverables;
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
}

function violatesLanguageMix(mix: LanguageMix, banglaPct: number): boolean {
  if (mix === "english") return banglaPct > 5;
  if (mix === "bangla") return banglaPct < 65;
  if (mix === "70-30") return banglaPct < 48;
  if (mix === "60-40") return banglaPct < 38;
  if (mix === "50-50") return banglaPct < 24 || banglaPct > 78;
  return false;
}

export async function runWrite(input: WriteInput): Promise<WriteOutput> {
  const progress = stageReporter(input.onProgress, "write");
  progress.start(
    `Writing the ${getLayoutMeta(input.request.layoutStyle).shortLabel} listing…`,
    `${input.request.length} length · ${input.request.tone} tone · ${input.request.languageMix} language mix`
  );

  const started = Date.now();
  const prompt = writePrompt({
    identity: input.identity,
    research: input.research,
    request: input.request,
    deepFacts: input.research.verifiedFacts,
  });

  const first = await generateJson<Partial<Deliverables>>({
    task: "write",
    parts: [{ text: prompt.user }],
    systemInstruction: prompt.system,
    schema: deliverablesSchema,
    temperature: 0.55,
    maxOutputTokens: 5200,
    timeoutMs: 42_000,
    budgetMs: 68_000,
    signal: input.signal,
  });

  let deliverables = normalizeDeliverables(first.data || {}, input.identity, input.request, input.research);
  let inputTokens = first.usage?.inputTokens || 0;
  let outputTokens = first.usage?.outputTokens || 0;
  let finalModel = first.model;

  const isStructuredModelOutput = Boolean(Array.isArray(first.data?.keyFeatures) && first.data?.keyFeatures.length);
  const measured = languageRatio(deliverables.plainText);

  if (isStructuredModelOutput && violatesLanguageMix(input.request.languageMix, measured.bangla)) {
    progress.progress(
      `Aligning copy to ${input.request.languageMix} language target…`,
      `First draft measured ${measured.bangla}% Bangla / ${measured.english}% English`
    );
    try {
      const repair = languageRepairPrompt({
        deliverables: first.data || {},
        request: input.request,
        productName: input.identity.productName,
      });
      const fixed = await generateJson<Partial<Deliverables>>({
        task: "write",
        parts: [{ text: repair.user }],
        systemInstruction: repair.system,
        schema: deliverablesSchema,
        temperature: 0.35,
        maxOutputTokens: 5200,
        timeoutMs: 36_000,
        budgetMs: 52_000,
        signal: input.signal,
      });
      deliverables = normalizeDeliverables(fixed.data || {}, input.identity, input.request, input.research);
      inputTokens += fixed.usage?.inputTokens || 0;
      outputTokens += fixed.usage?.outputTokens || 0;
      finalModel = fixed.model;
    } catch (error) {
      if (input.signal?.aborted) throw error;
    }
  }

  const ms = Date.now() - started;
  const words = deliverables.plainText.split(/\s+/).filter(Boolean).length;

  progress.done(
    `Listing drafted — ${words} words, ${deliverables.keyFeatures?.length || 0} key features, ${deliverables.specs.length} specs`,
    `Model ${finalModel} · ${ms}ms`
  );

  return {
    deliverables,
    model: finalModel,
    ms,
    inputTokens,
    outputTokens,
  };
}
