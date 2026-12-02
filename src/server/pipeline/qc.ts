import type { Deliverables, GenerationRequestInputs, ProductIdentity, ResearchBrief } from "../../types";
import { generateJson } from "../gemini";
import { qcSchema } from "../schemas";
import { qcPrompt } from "../prompts";
import { stageReporter, type ProgressFn } from "./types";

export interface QcInput {
  deliverables: Deliverables;
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
  signal?: AbortSignal;
  onProgress?: ProgressFn;
}

export interface QcOutput {
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  review: {
    score?: number;
    checks?: Array<{ id?: string; label?: string; status?: string; detail?: string }>;
    notes?: string[];
    summary?: string;
  };
}

export async function runQc(input: QcInput): Promise<QcOutput | null> {
  const progress = stageReporter(input.onProgress, "review");
  progress.start("Running the quality review pass…", "Factual accuracy, language mix, SEO and compliance");

  const started = Date.now();
  const prompt = qcPrompt({
    deliverables: input.deliverables,
    identity: input.identity,
    research: input.research,
    request: input.request,
  });

  try {
    const result = await generateJson<QcOutput["review"]>({
      task: "qc",
      parts: [{ text: prompt.user }],
      systemInstruction: prompt.system,
      schema: qcSchema,
      temperature: 0.2,
      maxOutputTokens: 3000,
      timeoutMs: 50_000,
      budgetMs: 62_000,
      signal: input.signal,
    });
    const score = typeof result.data?.score === "number" ? result.data.score : undefined;
    progress.done(
      score !== undefined ? `Quality review scored the listing ${score}/100` : "Quality review complete",
      `Model ${result.model} · ${result.ms}ms`
    );
    return {
      model: result.model,
      ms: Date.now() - started,
      inputTokens: result.usage?.inputTokens || 0,
      outputTokens: result.usage?.outputTokens || 0,
      review: result.data || {},
    };
  } catch (error) {
    if (input.signal?.aborted) throw error;
    progress.warn(
      "AI quality review was skipped — deterministic checks still ran.",
      error instanceof Error ? error.message.slice(0, 200) : undefined
    );
    return null;
  }
}
