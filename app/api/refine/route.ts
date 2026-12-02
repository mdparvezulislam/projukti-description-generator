import type { GenerationResult, RefineRequest, TaskKind } from "@/src/types";
import { enforceRateLimit } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";
import { nowIso } from "@/src/server/lib/text";
import { runRefine } from "@/src/server/pipeline/refine";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    await enforceRateLimit(request, {
      scope: "generate",
      windowMs: 10 * 60 * 1000,
      max: 80,
      label: "generation requests",
    });
    const body = await readJsonBody<RefineRequest>(request);
    const instruction = typeof body?.instruction === "string" ? body.instruction.trim() : "";
    if (!instruction) throw new AppError("BAD_REQUEST", "Describe what you want changed.");
    if (instruction.length > 600) throw new AppError("BAD_REQUEST", "Keep the instruction under 600 characters.");
    const result = body?.result;
    if (!result?.deliverables?.formattedHtml || !result.identity || !result.research || !result.input) {
      throw new AppError("BAD_REQUEST", "The listing to refine is incomplete.");
    }

    const refined = await runRefine({ result, instruction, signal: request.signal });
    const nextResult: GenerationResult = {
      ...result,
      deliverables: refined.deliverables,
      quality: refined.quality,
      meta: {
        ...result.meta,
        models: { ...result.meta.models, refine: refined.model } as Partial<Record<TaskKind, string>>,
        timings: { ...result.meta.timings, refine: refined.ms },
        totalMs: result.meta.totalMs + refined.ms,
        cached: false,
        notice: undefined,
        generatedAt: nowIso(),
      },
    };

    return jsonResponse({
      ok: true,
      deliverables: refined.deliverables,
      quality: refined.quality,
      result: nextResult,
      message: `Listing revised with ${refined.model}.`,
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
