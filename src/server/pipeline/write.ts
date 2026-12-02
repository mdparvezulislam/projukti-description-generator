import type { Deliverables, GenerationRequestInputs, ProductIdentity, ResearchBrief } from "../../types";
import { getLayoutMeta } from "../../lib/layouts";
import { generateJson } from "../gemini";
import { deliverablesSchema } from "../schemas";
import { writePrompt } from "../prompts";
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

  const result = await generateJson<Partial<Deliverables>>({
    task: "write",
    parts: [{ text: prompt.user }],
    systemInstruction: prompt.system,
    schema: deliverablesSchema,
    temperature: 0.65,
    maxOutputTokens: 10240,
    timeoutMs: 115_000,
    budgetMs: 140_000,
    signal: input.signal,
  });

  const deliverables = normalizeDeliverables(result.data || {}, input.identity, input.request, input.research);
  const ms = Date.now() - started;
  const words = deliverables.plainText.split(/\s+/).filter(Boolean).length;

  progress.done(
    `Listing drafted — ${words} words, ${deliverables.keyFeatures?.length || 0} key features, ${deliverables.specs.length} specs`,
    `Model ${result.model} · ${result.ms}ms`
  );

  return {
    deliverables,
    model: result.model,
    ms,
    inputTokens: result.usage?.inputTokens || 0,
    outputTokens: result.usage?.outputTokens || 0,
  };
}
