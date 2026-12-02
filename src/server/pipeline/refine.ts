import type {
  Deliverables,
  GenerationMode,
  GenerationResult,
  QualityReport,
} from "../../types";
import { generateJson } from "../gemini";
import { deliverablesSchema } from "../schemas";
import { refinePrompt } from "../prompts";
import { normalizeDeliverables, runDeterministicQuality } from "./validate";

export interface RefineInput {
  result: GenerationResult;
  instruction: string;
  signal?: AbortSignal;
}

export interface RefineOutput {
  deliverables: Deliverables;
  quality: QualityReport;
  model: string;
  ms: number;
  mode: GenerationMode;
}

export async function runRefine(input: RefineInput): Promise<RefineOutput> {
  const { result, instruction } = input;
  const started = Date.now();

  const prompt = refinePrompt({
    deliverables: result.deliverables,
    request: result.input,
    identity: result.identity,
    research: result.research,
    instruction,
  });

  const response = await generateJson<Partial<Deliverables>>({
    task: "refine",
    parts: [{ text: prompt.user }],
    systemInstruction: prompt.system,
    schema: deliverablesSchema,
    temperature: 0.55,
    maxOutputTokens: 8192,
    timeoutMs: 100_000,
    budgetMs: 125_000,
    signal: input.signal,
  });

  const deliverables = normalizeDeliverables(
    response.data || {},
    result.identity,
    result.input,
    result.research
  );

  const quality = runDeterministicQuality({
    deliverables,
    identity: result.identity,
    research: result.research,
    request: result.input,
    allowAbsoluteClaims: /original|authentic|ওয়ারেন্টি|warranty/i.test(result.input.notes || ""),
  });

  return {
    deliverables,
    quality,
    model: response.model,
    ms: Date.now() - started,
    mode: result.meta.mode,
  };
}
